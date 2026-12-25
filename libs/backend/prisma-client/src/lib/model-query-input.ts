import type { Contract, ContractModel, ModelName, ModelNamespace, CreateDto, WhereDto, WhereUniqueDto } from '@db/prisma/client';
import type { CreateInput } from '@prisma/orm-postgres/orm-client';
import { createScalarFilters, type Condition } from './scalar-filters';
import { scalarUpdateValue, toDate } from './scalar-updates';
import { BadRequestException } from '@nestjs/common';
import { and, not, or } from '@prisma/orm-postgres/orm-client';
import { Prisma, prisma8Contract } from '@db/prisma/client';

export type Input = Record<string, unknown>;
export type Model = {
  fields: Record<string, { type: { codecId: string }; many?: unknown }>;
  relations?: Record<string, { cardinality: string; to: { model: string; namespace: string }; on: { localFields: string[]; targetFields: string[] } }>;
};

type StorageTable = {
  primaryKey?: { columns: string[] };
  indexes?: { columns?: string[]; unique?: boolean }[];
  uniques?: { columns: string[] }[];
};
type ModelRef = { namespace: string; model: string };
export function modelKey({ namespace, model }: ModelRef): string {
  return namespace === 'public' ? model : `${namespace}.${model}`;
}

export const models: Record<string, Model> = Object.create(null);
const tables: Record<string, StorageTable> = Object.create(null);
const storage: Record<string, { entries: { table: Record<string, StorageTable> } }> = prisma8Contract.storage.namespaces;
for (const [namespace, domain] of Object.entries(prisma8Contract.domain.namespaces)) {
  for (const [model, definition] of Object.entries(domain.models)) {
    const key = modelKey({ namespace, model });
    models[key] = definition;
    tables[key] = storage[definition.storage.namespaceId].entries.table[definition.storage.table];
  }
}

export function modelRef(key: string) {
  if (!models[key]) invalid(key);
  const separator = key.indexOf('.');
  return separator < 0
    ? { namespace: 'public', model: key }
    : { namespace: key.slice(0, separator), model: key.slice(separator + 1) };
}

export function primaryFields(model: string): string[] {
  return tables[model]?.primaryKey?.columns ?? [];
}

function uniqueKeys(model: string): string[][] {
  const table = tables[model] ?? invalid(model);
  return [
    primaryFields(model),
    ...(table.uniques ?? []).map((key) => key.columns),
    ...(table.indexes ?? []).filter((index) => index.unique).map((index) => index.columns ?? []),
  ].filter((fields) => fields.length);
}

export function uniqueCriteria(model: string, value: unknown): Input {
  const criteria = asInput(value);
  for (const fields of uniqueKeys(model)) {
    const compound = fields.length > 1 ? criteria[fields.join('_')] : undefined;
    const source = compound ? asInput(compound) : criteria;
    if (fields.every((field) => source[field] != null && typeof source[field] !== 'object')) {
      return Object.fromEntries(fields.map((field) => [field, source[field]]));
    }
  }
  return invalid(`${model} requires a unique key`);
}

const scalarKinds = new Map<string, 'string' | 'number' | 'boolean' | 'date'>([
  ['pg/text@1', 'string'],
  ['pg/enum@1', 'string'],
  ['pg/int4@1', 'number'],
  ['pg/int2@1', 'number'],
  ['pg/bool@1', 'boolean'],
  ['pg/timestamp-date@1', 'date'],
  ['pg/timestamptz-date@1', 'date'],
] as const);

export function own<T>(record: Record<string, T> | undefined, key: string): T | undefined {
  return record && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

export function entries(input: Input) {
  return Object.entries(input).filter(([, value]) => value !== undefined);
}

export function invalid(field: string): never {
  throw new BadRequestException(`Unsupported query input: ${field}`);
}

export function asInput(value: unknown): Input {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid('expected an object');
  return value as Input;
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

interface RelationPredicate {
  some(predicate?: (row: unknown) => Condition): Condition;
  none(predicate?: (row: unknown) => Condition): Condition;
  every(predicate: (row: unknown) => Condition): Condition;
}

export function modelFilters(model: string, row: unknown, where: Input): Condition[] {
  const shape = models[model] ?? invalid(model);
  const columns = row as Record<string, RelationPredicate>;
  return entries(where).flatMap(([key, value]) => {
    if (key === 'AND' || key === 'OR' || key === 'NOT') {
      const terms = list(value).map((term) => modelFilters(model, row, asInput(term))).filter((term) => term.length);
      if (key === 'OR') return [or(...terms.map((term) => and(...term)))];
      return terms.map((term) => key === 'NOT' ? not(and(...term)) : and(...term));
    }

    const relation = own(shape.relations, key);
    if (relation) {
      const accessor = columns[key];
      const condition = (filter: unknown) => (related: unknown) =>
        and(...modelFilters(modelKey(relation.to), related, asInput(filter)));
      if (value === null) return [accessor.none()];
      const filter = asInput(value);
      if (relation.cardinality === '1:N' || relation.cardinality === 'N:M') {
        return entries(filter).map(([operator, argument]) => {
          if (operator === 'every') return accessor.every(condition(argument));
          if (operator === 'some' || operator === 'none') return accessor[operator](condition(argument));
          return invalid(`${key}.${operator}`);
        });
      }
      if (!('is' in filter || 'isNot' in filter)) return [accessor.some(condition(filter))];
      return entries(filter).map(([operator, argument]) => {
        if (operator === 'is') return argument === null ? accessor.none() : accessor.some(condition(argument));
        if (operator === 'isNot') return argument === null ? accessor.some() : accessor.none(condition(argument));
        return invalid(`${key}.${operator}`);
      });
    }

    const field = own(shape.fields, key);
    if (!field && value && typeof value === 'object' && !Array.isArray(value)) {
      const nested = entries(asInput(value));
      if (uniqueKeys(model).some((fields) => fields.length > 1 && fields.join('_') === key
          && nested.length === fields.length && nested.every(([name]) => fields.includes(name)))) {
        return modelFilters(model, row, asInput(value));
      }
    }
    const kind = field && !field.many && scalarKinds.get(field.type.codecId);
    if (!kind) return invalid(`${model}.${key}`);
    return createScalarFilters({ [key]: kind }).filters(row, { [key]: value });
  });
}

export interface IncludeCollection {
  include(field: string, refine?: (query: IncludeCollection) => IncludeCollection): IncludeCollection;
  where(predicate: (row: unknown) => Condition): IncludeCollection;
  orderBy(order: (row: unknown) => unknown): IncludeCollection;
  select(...fields: string[]): IncludeCollection;
  limit(take: number): IncludeCollection;
  offset(skip: number): IncludeCollection;
}

export function modelIncludes(model: string, query: IncludeCollection, include: Input): IncludeCollection {
  for (const [key, value] of entries(include)) {
    if (value === false) continue;
    const relation = own(models[model].relations, key);
    if (!relation) invalid(`${model}.${key}`);
    if (value === true) {
      query = query.include(key);
      continue;
    }
    const target = modelKey(relation.to);
    query = query.include(key, (branch) => {
      for (const [option, argument] of entries(asInput(value))) {
        switch (option) {
          case 'where':
            branch = branch.where((row) => and(...modelFilters(target, row, asInput(argument))));
            break;
          case 'include':
            branch = modelIncludes(target, branch, asInput(argument));
            break;
          case 'select': {
            const fields: string[] = [];
            const nested: Input = {};
            for (const [field, selected] of entries(asInput(argument))) {
              if (selected === false) continue;
              if (own(models[target].fields, field) && selected === true) fields.push(field);
              else nested[field] = selected;
            }
            branch = modelIncludes(target, branch.select(...fields), nested);
            break;
          }
          case 'orderBy':
            for (const order of list(argument)) {
              for (const [field, direction] of entries(asInput(order))) {
                if (!own(models[target].fields, field) || (direction !== 'asc' && direction !== 'desc')) invalid(field);
                branch = branch.orderBy((row) =>
                  (row as Record<string, Record<'asc' | 'desc', () => unknown>>)[field][direction]());
              }
            }
            break;
          case 'skip':
          case 'take':
            if (typeof argument !== 'number' || !Number.isSafeInteger(argument) || argument < 0) invalid(option);
            branch = option === 'skip' ? branch.offset(argument) : branch.limit(argument);
            break;
          default:
            invalid(option);
        }
      }
      return branch;
    });
  }
  return query;
}

interface RelationMutator {
  create(data: Input | Input[], options?: { onConflict: 'skip' | 'connect'; conflictOn?: string[] }): unknown;
  connect(criteria: Input | Input[]): unknown;
  disconnect(criteria?: Input | Input[]): unknown;
  where(filter: (row: unknown) => Condition): {
    updateFirst(data: Input): unknown;
    updateAll(data: Input): unknown;
    deleteFirst(): unknown;
    deleteAll(): unknown;
  };
}

export function modelWrite(model: string, input: Input, update = false): Input {
  const data: Input = {};
  const shape = models[model] ?? invalid(model);
  for (const [key, value] of entries(input)) {
    const field = own(shape.fields, key);
    if (field) {
      const codec = field.type.codecId;
      if (codec === 'pg/json@1' || codec === 'pg/jsonb@1') {
        if (value === Prisma.JsonNull) invalid(`${model}.${key} JSON null`);
        data[key] = value === Prisma.DbNull ? null : value;
      } else {
        const operand = update && !Array.isArray(value) && !ArrayBuffer.isView(value)
          ? scalarUpdateValue(value)
          : value;
        if (operand === undefined) invalid(`${model}.${key}`);
        data[key] = scalarKinds.get(codec) === 'date' && typeof operand === 'string' ? toDate(operand) : operand;
      }
      continue;
    }

    const relation = own(shape.relations, key);
    if (!relation) invalid(`${model}.${key}`);
    const target = modelKey(relation.to);
    // A direct foreign-key connection needs no nested relation operation.
    if (relation.cardinality === 'N:1') {
      const specification = asInput(value);
      if (Object.keys(specification).length === 1 && specification['connect']) {
        const connect = asInput(specification['connect']);
        const fields = relation.on.targetFields;
        const compound = fields.length > 1 && Object.keys(connect).length === 1
          ? connect[fields.join('_')] : undefined;
        const criteria = compound === undefined ? connect : asInput(compound);
        if (Object.keys(criteria).length === relation.on.targetFields.length &&
            relation.on.targetFields.every((name) => criteria[name] !== undefined)) {
          relation.on.localFields.forEach((name, index) => {
            // Composite relations can share companyId. Never silently replace
            // an explicit scope or one supplied by a previous connection.
            const linked = criteria[fields[index]];
            const explicit = update ? scalarUpdateValue(input[name]) : input[name];
            if ((explicit !== undefined && explicit !== linked) ||
                (data[name] !== undefined && data[name] !== linked)) invalid(`${model}.${name}`);
            data[name] = linked;
          });
          continue;
        }
      }
    }
    const many = relation.cardinality === '1:N' || relation.cardinality === 'N:M';
    const operations = entries(asInput(value));
    if (update === false && operations.some(([operation]) =>
      !['create', 'createMany', 'connect', 'connectOrCreate'].includes(operation))) {
      invalid(`${model}.${key} create operations`);
    }
    data[key] = (mutator: RelationMutator) => {
      const mutations = operations.flatMap(([operation, argument]) => {
        switch (operation) {
          case 'create': {
            const rows = list(argument).map((child) => modelWrite(target, asInput(child)));
            return rows.length ? [mutator.create(many ? rows : rows[0])] : [];
          }
          case 'createMany': {
            const { data: rows, skipDuplicates } = asInput(argument);
            const children = list(rows).map((child) => modelWrite(target, asInput(child)));
            return children.length ? [mutator.create(children, skipDuplicates ? { onConflict: 'skip' } : undefined)] : [];
          }
          case 'connect': {
            const criteria = list(argument).map(asInput);
            return criteria.length ? [mutator.connect(many ? criteria : criteria[0])] : [];
          }
          case 'connectOrCreate':
            return list(argument).map((item) => {
              const { where, create } = asInput(item);
              const row = modelWrite(target, asInput(create));
              const keys = entries(asInput(where));
              if (!keys.length || keys.some(([field, expected]) => row[field] !== expected)) {
                invalid(`${key}.connectOrCreate requires matching unique values in where and create`);
              }
              return mutator.create(row, { onConflict: 'connect', conflictOn: keys.map(([field]) => field) });
            });
          case 'disconnect': {
            if (argument === false) return [];
            if (argument === true) return [mutator.disconnect()];
            return [mutator.disconnect(list(argument).map(asInput))];
          }
          case 'update':
          case 'updateMany':
          case 'delete':
          case 'deleteMany':
            return list(argument).flatMap((item) => {
              if (item === false) return [];
              const spec = item === true ? {} : asInput(item);
              const writes = operation === 'update' || operation === 'updateMany';
              const filter = writes || !many ? asInput(spec['where'] ?? {}) : spec;
              // Prisma 8 exposes *First only for to-one relations. A single
              // mutation on a collection must still target a unique record.
              if (many && (operation === 'update' || operation === 'delete')) {
                uniqueCriteria(target, filter);
              }
              if (!many && (operation === 'updateMany' || operation === 'deleteMany')) {
                invalid(`${key}.${operation} requires a collection`);
              }
              const selected = mutator.where((row) => and(...modelFilters(target, row, filter)));
              if (!writes) return [many ? selected.deleteAll() : selected.deleteFirst()];
              const changes = modelWrite(target, asInput(spec['data'] ?? spec), true);
              if (Object.values(changes).some((value) => typeof value === 'function')) {
                invalid(`${key}.${operation} with nested relations`);
              }
              if (models[target].fields['updatedAt'] && changes['updatedAt'] === undefined) {
                changes['updatedAt'] = new Date();
              }
              return [many ? selected.updateAll(changes) : selected.updateFirst(changes)];
            });
          default:
            return invalid(`${key}.${operation}`);
        }
      });
      if (!many && mutations.length > 1) invalid(`${key} accepts one nested operation`);
      return many ? mutations : mutations[0] ?? [];
    };
  }
  return data;
}

// Keep HTTP conversions at the boundary, leaving projections and execution to the native ORM.
export function createData<M extends ContractModel>(model: M, data: CreateDto<M>): CreateInput<Contract, ModelName<M>, ModelNamespace<M>> {
  return modelWrite(model, asInput(data)) as CreateInput<Contract, ModelName<M>, ModelNamespace<M>>;
}

export function whereDto<M extends ContractModel>(model: M, where: WhereDto<M> = {}) {
  const criteria = asInput(where);
  return (row: unknown) => and(...modelFilters(model, row, criteria));
}

export function uniqueWhere<M extends ContractModel>(model: M, where: WhereUniqueDto<M>) {
  uniqueCriteria(model, where);
  // Preserve additional predicates (ownership, soft deletion) alongside the key.
  return whereDto(model, where);
}
