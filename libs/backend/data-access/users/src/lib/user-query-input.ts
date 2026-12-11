import { createScalarFilters, scalarUpdateValue, toDate } from '@db/prisma-client';
import { BadRequestException } from '@nestjs/common';
import { and, not, or, type Condition } from '@prisma/orm-postgres/orm-client';
import { Prisma, prisma8Contract } from '@db/prisma/backend';

type Input = Record<string, unknown>;
type Model = {
  fields: Record<string, { type: { codecId: string }; many?: unknown }>;
  relations?: Record<string, { cardinality: string; to: { model: string } }>;
};

const models: Record<string, Model> = prisma8Contract.domain.namespaces.public.models;
const scalarKinds = new Map<string, 'string' | 'number' | 'boolean' | 'date'>([
  ['pg/text@1', 'string'],
  ['pg/enum@1', 'string'],
  ['pg/int4@1', 'number'],
  ['pg/bool@1', 'boolean'],
  ['pg/timestamp-date@1', 'date'],
] as const);

function own<T>(record: Record<string, T> | undefined, key: string): T | undefined {
  return record && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

function entries(input: Input) {
  return Object.entries(input).filter(([, value]) => value !== undefined);
}

function invalid(field: string): never {
  throw new BadRequestException(`Unsupported user query input: ${field}`);
}

function asInput(value: unknown): Input {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid('expected an object');
  return value as Input;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

interface RelationPredicate {
  some(predicate?: (row: unknown) => Condition): Condition;
  none(predicate?: (row: unknown) => Condition): Condition;
  every(predicate: (row: unknown) => Condition): Condition;
}

export function modelFilters(model: string, row: unknown, where: Input): Condition[] {
  const shape = models[model];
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
        and(...modelFilters(relation.to.model, related, asInput(filter)));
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
    const target = relation.to.model;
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
    update(data: Input): unknown;
    updateAll(data: Input): unknown;
    delete(): unknown;
    deleteAll(): unknown;
  };
}

export function modelWrite(model: string, input: Input, update = false): Input {
  const data: Input = {};
  const shape = models[model];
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
        data[key] = codec === 'pg/timestamp-date@1' && typeof operand === 'string' ? toDate(operand) : operand;
      }
      continue;
    }

    const relation = own(shape.relations, key);
    if (!relation) invalid(`${model}.${key}`);
    const target = relation.to.model;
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
              const selected = mutator.where((row) => and(...modelFilters(target, row, filter)));
              if (operation === 'delete') return [selected.delete()];
              if (operation === 'deleteMany') return [selected.deleteAll()];
              const changes = modelWrite(target, asInput(spec['data'] ?? spec), true);
              if (Object.values(changes).some((value) => typeof value === 'function')) {
                invalid(`${key}.${operation} with nested relations`);
              }
              if (models[target].fields['updatedAt'] && changes['updatedAt'] === undefined) {
                changes['updatedAt'] = new Date();
              }
              return [operation === 'update' ? selected.update(changes) : selected.updateAll(changes)];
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
