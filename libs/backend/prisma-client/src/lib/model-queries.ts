import { NotFoundException } from '@nestjs/common';
import {
  and,
  type Filtered,
  type ModelAccessor,
  type ModelCallbackTools,
  type MutationUpdateInput,
  type ScalarUpdateValues,
} from '@prisma/orm-postgres/orm-client';
import type {
  Contract,
  ContractModel,
  ModelName,
  ModelNamespace,
  createPrisma8Client,
  IncludeDto,
  ListOptions,
  ModelPayload,
  SelectDto,
  UpdateDto,
  WhereUniqueDto,
} from '@db/prisma/client';
import { atOrAfterCursor, type Condition } from './scalar-filters';
import { integerUpdateValue } from './scalar-updates';
import {
  asInput,
  entries,
  invalid,
  list,
  modelFilters,
  modelWrite,
  models,
  modelKey,
  modelRef,
  own,
  primaryFields,
  uniqueCriteria,
  type Input,
} from './model-query-input';

type Database = Awaited<ReturnType<typeof createPrisma8Client>>;

type SortOptions = { nulls: 'first' | 'last' };
interface Orderable {
  asc(options: SortOptions): unknown;
  desc(options: SortOptions): unknown;
}
type QueryRow = Record<string, Orderable>;
interface QueryContext {
  fns: {
    raw(strings: TemplateStringsArray, ...values: unknown[]): { returns(codec: string): Orderable };
  };
}

// Dynamic HTTP DTOs are checked against the contract before accessing the ORM.
interface Query {
  where(predicate: (row: unknown) => Condition): Query;
  orderBy(order: (row: QueryRow, context: QueryContext) => unknown): Query;
  include(field: string, refine?: (query: Query) => unknown): Query;
  select(...fields: string[]): Query;
  limit(take: number): Query;
  offset(skip: number): Query;
  distinct(...fields: string[]): Query;
  count(): unknown;
  combine(parts: Record<string, unknown>): unknown;
  first(): Promise<Input | null>;
  all(): PromiseLike<Input[]>;
  aggregate(select: (row: { count(): unknown }) => Input): Promise<{ total: number }>;
  create(data: Input): Promise<Input>;
  updateFirst(data: Input): Promise<Input | null>;
  deleteFirst(): Promise<Input | null>;
  forNoKeyUpdate(): Query;
}


function collection(orm: Database['orm'], model: ContractModel): Query {
  const ref = modelRef(model);
  const namespace = orm[ref.namespace as keyof Database['orm']];
  return (namespace as unknown as Record<string, Query>)[ref.model];
}

function filter(model: string, query: Query, where: unknown = {}): Query {
  return query.where((row) => and(...modelFilters(model, row, asInput(where))));
}

type SortTerm = {
  field: string;
  path: string[];
  codec?: string;
  count?: boolean;
  direction: 'asc' | 'desc';
  nulls: 'first' | 'last';
};

function directions(model: string, order: unknown, reverse: boolean, path: string[] = []): SortTerm[] {
  return list(order ?? {}).flatMap((item) => entries(asInput(item))).flatMap(([field, value]) => {
    const relation = own(models[model].relations, field);
    if (relation) {
      const nested = asInput(value);
      if (relation.cardinality === '1:N' || relation.cardinality === 'N:M') {
        return [sortTerm(field, [...path, field], nested['_count'], reverse, undefined, true)];
      }
      return directions(modelKey(relation.to), value, reverse, [...path, field]);
    }
    const definition = own(models[model].fields, field);
    if (!definition) invalid(`${model}.${field} ordering`);
    return [sortTerm(field, [...path, field], value, reverse, definition.type.codecId)];
  });
}

function sortTerm(field: string, path: string[], value: unknown, reverse: boolean, codec?: string, count = false): SortTerm {
  const sort = typeof value === 'string' ? value : asInput(value)['sort'];
  if (sort !== 'asc' && sort !== 'desc') invalid(field);
  const nulls = typeof value === 'string' ? undefined : asInput(value)['nulls'];
  if (nulls !== undefined && nulls !== 'first' && nulls !== 'last') invalid(field);
  const placement = nulls ?? (sort === 'asc' ? 'last' : 'first');
  return {
    field, path, codec, count,
    direction: reverse ? (sort === 'asc' ? 'desc' : 'asc') : sort,
    nulls: reverse ? (placement === 'first' ? 'last' : 'first') : placement,
  };
}

function orderRows(query: Query, order: SortTerm[]) {
  for (const { path, codec, count, direction, nulls } of order) {
    query = query.orderBy((row, { fns }) => {
      const accessor = path.reduce<unknown>((object, field) => (object as Record<string, unknown>)[field], row);
      const value = count
        ? (accessor as { count(): Orderable }).count()
        : codec === 'pg/bool@1'
          ? fns.raw`CAST(${accessor} AS integer)`.returns('pg/int4@1')
          : codec === 'pg/enum@1' ? fns.raw`${accessor}`.returns('pg/text@1') : accessor as Orderable;
      return value[direction]({ nulls });
    });
  }
  return query;
}

function relationCounts(model: string, options: Input): Input {
  const count = options['_count'];
  if (!count) return {};
  if (count === true) {
    return Object.fromEntries(entries(models[model].relations ?? {})
      .filter(([, relation]) => ['1:N', 'N:M'].includes(asInput(relation)['cardinality'] as string))
      .map(([name]) => [name, true]));
  }
  return asInput(asInput(count)['select']);
}

function applyDistinct(model: string, query: Query, distinct: unknown): Query {
  if (distinct === undefined) return query;
  const fields = list(distinct);
  if (!fields.every((field): field is string => typeof field === 'string' && !!own(models[model].fields, field))) {
    return invalid(`${model} distinct`);
  }
  return fields.length ? query.distinct(...fields) : query;
}

function project(model: string, query: Query, options: Input): Query {
  const selected = options['select'] ? asInput(options['select']) : undefined;
  const includes = selected ?? asInput(options['include'] ?? {});
  const omit = options['omit'] ? asInput(options['omit']) : undefined;
  if (selected) {
    query = query.select(...entries(selected).filter(([field, value]) => value === true && own(models[model].fields, field)).map(([field]) => field));
  } else if (omit) {
    for (const [field] of entries(omit)) if (!own(models[model].fields, field)) invalid(field);
    query = query.select(...Object.keys(models[model].fields).filter((field) => omit[field] !== true));
  }
  const counts = relationCounts(model, includes);
  const names = new Set([...Object.keys(includes), ...Object.keys(counts)]);
  names.delete('_count');

  for (const name of names) {
    const value = includes[name];
    const count = counts[name];
    if (!value && !count) continue;
    if (selected && own(models[model].fields, name)) continue;
    const relation = own(models[model].relations, name);
    if (!relation) invalid(`${model}.${name}`);
    const target = modelKey(relation.to);
    query = query.include(name, (branch) => {
      let rows = branch;
      if (value && value !== true) {
        const args = asInput(value);
        rows = filter(target, rows, args['where']);
        rows = orderRows(rows, directions(target, args['orderBy'], false));
        rows = applyDistinct(target, rows, args['distinct']);
        if (typeof args['skip'] === 'number') rows = rows.offset(args['skip']);
        if (typeof args['take'] === 'number') rows = rows.limit(args['take']);
        rows = project(target, rows, args);
      }
      if (!count) return rows;
      const counted = count === true ? branch : filter(target, branch, asInput(count)['where']);
      return value ? branch.combine({ rows, count: counted.count() }) : counted.count();
    });
  }
  return query;
}

function response(model: string, row: Input, options: Input): Input {
  const includes = asInput(options['select'] ?? options['include'] ?? {});
  const counts = relationCounts(model, includes);
  const result = { ...row };
  if (includes['_count']) {
    const values: Input = {};
    for (const [name, enabled] of entries(counts)) {
      if (!enabled) continue;
      if (includes[name]) {
        const combined = asInput(row[name]);
        values[name] = combined['count'];
        result[name] = combined['rows'];
      } else {
        values[name] = row[name];
        delete result[name];
      }
    }
    result['_count'] = values;
  }
  for (const [name, value] of entries(includes)) {
    const relation = own(models[model].relations, name);
    if (!relation || !value || value === true || result[name] == null) continue;
    const nested = (item: unknown) => response(modelKey(relation.to), asInput(item), asInput(value));
    result[name] = Array.isArray(result[name]) ? (result[name] as unknown[]).map(nested) : nested(result[name]);
  }
  return result;
}

function write(model: string, data: Input, current?: Input) {
  const values = { ...data };
  if (current) {
    for (const [field, value] of entries(values)) {
      if (own(models[model].fields, field)?.type.codecId !== 'pg/int4@1' || !value || typeof value !== 'object') continue;
      const operation = asInput(value);
      if (Object.keys(operation).some((key) => ['increment', 'decrement', 'multiply', 'divide'].includes(key))) {
        values[field] = current[field] === null ? null : integerUpdateValue(operation, current[field] as number);
      }
    }
  }
  return modelWrite(model, values, current !== undefined);
}

async function applyRelationSets(
  model: ContractModel,
  orm: Database['orm'],
  query: Query,
  data: Input,
): Promise<Input> {
  const result = { ...data };
  for (const [name, value] of entries(data)) {
    const relation = own(models[model].relations, name);
    if (!relation || !value || typeof value !== 'object') continue;
    const changes = asInput(value);
    if (changes['set'] === undefined) continue;
    if (!['1:N', 'N:M'].includes(relation.cardinality)) invalid(`${model}.${name}.set`);

    const target = modelKey(relation.to) as ContractModel;
    const keyOf = (row: Input) => Object.fromEntries(primaryFields(target).map((field) => [field, row[field]]));
    const parent = required(await query.include(name).first(), model);
    const existing = (parent[name] as Input[]).map(keyOf);
    const desired: Input[] = [];
    for (const item of list(changes['set'])) {
      uniqueCriteria(target, item);
      desired.push(keyOf(required(await filter(target, collection(orm, target), item).first(), target)));
    }
    const contains = (rows: Input[], key: Input) => rows.some((row) =>
      Object.keys(key).every((field) => row[field] === key[field]));
    const connect = desired.filter((key) => !contains(existing, key));
    const disconnect = existing.filter((key) => !contains(desired, key));
    const rest = { ...changes };
    delete rest['set'];
    if (disconnect.length) rest['disconnect'] = [...disconnect, ...(rest['disconnect'] ? list(rest['disconnect']) : [])];
    if (connect.length) rest['connect'] = [...connect, ...(rest['connect'] ? list(rest['connect']) : [])];
    if (Object.keys(rest).length) result[name] = rest;
    else delete result[name];
  }
  return result;
}

function required(row: Input | null, model: string): Input {
  if (!row) throw new NotFoundException(`${model} not found`);
  return row;
}

async function runPage<Row>(
  model: ContractModel,
  root: Query,
  options: Input,
  read: (query: Query) => PromiseLike<Row[]>,
): Promise<Row[]> {
  let query = filter(model, root, options['where']);
  const take = options['take'] as number | undefined;
  const reverse = take !== undefined && take < 0;
  const paginated = options['cursor'] || take !== undefined || options['skip'] !== undefined;
  const defaultOrder = paginated ? Object.fromEntries(primaryFields(model).map((key) => [key, 'asc'])) : undefined;
  const order = directions(model, options['orderBy'] ?? defaultOrder, reverse);
  if (options['cursor']) {
    if (order.some((term) => term.path.length > 1 || term.count)) invalid('cursor with relation ordering');
    uniqueCriteria(model, options['cursor']);
    const anchor = await filter(model, root, options['cursor']).first();
    if (!anchor) return [];
    query = query.where((row) => atOrAfterCursor(row, anchor as Record<string, string | number | boolean | Date | null>, order));
  }
  query = orderRows(query, order);
  query = applyDistinct(model, query, options['distinct']);
  if (typeof options['skip'] === 'number') query = query.offset(options['skip']);
  if (take !== undefined) query = query.limit(Math.abs(take));
  const rows = await read(query);
  return reverse ? rows.reverse() : rows;
}

type PageOptions<M extends ContractModel> = Omit<ListOptions<M>, 'select' | 'include' | 'omit'>;
type ModelCollection<M extends ContractModel> = Database['orm'][ModelNamespace<M>][ModelName<M> & keyof Database['orm'][ModelNamespace<M>]];

// Only filtering and pagination are dynamic. Keep each service's projection typed by Prisma.
export function readPage<M extends ContractModel, Row>(
  db: Database,
  model: M,
  options: PageOptions<NoInfer<M>>,
  read: (query: ModelCollection<M>) => PromiseLike<Row[]>,
): Promise<Row[]> {
  return runPage(model, collection(db.orm, model), options, (query) => read(query as unknown as ModelCollection<M>));
}

// Scope the native query before applying a GraphQL selection or dynamic HTTP includes.
export function projectFields<M extends ContractModel, const A extends { select: SelectDto<M> } | { include?: IncludeDto<M> }>(
  model: M,
  scoped: Pick<ModelCollection<NoInfer<M>>, 'select' | 'include'>,
  options: A,
) {
  const query = project(model, scoped as unknown as Query, options);
  const mapRow = (row: Input) => response(model, row, options) as ModelPayload<M, A>;
  return {
    async first() {
      const row = await query.first();
      return row && mapRow(row);
    },
    async all() {
      return (await query.all()).map(mapRow);
    },
  };
}

async function lockedUpdate<Row>(
  model: ContractModel,
  orm: Database['orm'],
  where: unknown,
  data: unknown,
  apply: (query: Query, values: Input) => PromiseLike<Row | null>,
  missing: string | (() => Promise<Row>) = `${model} not found`,
): Promise<Row> {
  const query = filter(model, collection(orm, model), where);
  const current = await query.forNoKeyUpdate().first();
  if (!current) {
    if (typeof missing === 'function') return missing();
    throw new NotFoundException(missing);
  }
  const values = await applyRelationSets(model, orm, query, asInput(data));
  const row = await apply(query, write(model, values, current));
  if (row === null) throw new NotFoundException(typeof missing === 'string' ? missing : `${model} not found`);
  return row;
}

type UpdateAction<M extends ContractModel, Row> = (
  query: Filtered<ModelCollection<M>>,
  values: MutationUpdateInput<Contract, ModelName<M>, ModelNamespace<M>>,
) => PromiseLike<Row | null>;

export function updateWithRelations<M extends ContractModel, const I extends IncludeDto<M>>(
  model: M, include: I,
): UpdateAction<M, ModelPayload<M, { include: I }>> {
  return async (query, values) => {
    const options = { include };
    const scoped = project(model, query as unknown as Query, options);
    const row = await scoped.updateFirst(values as Input);
    return row && response(model, row, options) as ModelPayload<M, typeof options>;
  };
}

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

// Convert HTTP arithmetic and relation operations under the same lock as the write.
export function updateInTransaction<M extends ContractModel, Row>(
  tx: Transaction,
  model: M,
  where: WhereUniqueDto<NoInfer<M>>,
  data: UpdateDto<NoInfer<M>>,
  apply: UpdateAction<M, Row>,
  missing?: string | (() => Promise<Row>),
): Promise<Row> {
  uniqueCriteria(model, where);
  return lockedUpdate(model, tx.orm, where, data,
    (query, values) => apply(
      query as unknown as Filtered<ModelCollection<M>>,
      values as MutationUpdateInput<Contract, ModelName<M>, ModelNamespace<M>>,
    ), missing);
}

export function updateRow<M extends ContractModel, Row>(
  db: Database,
  model: M,
  where: WhereUniqueDto<NoInfer<M>>,
  data: UpdateDto<NoInfer<M>>,
  apply: UpdateAction<M, Row>,
  missing?: string,
): Promise<Row> {
  return db.transaction((tx) => updateInTransaction(tx, model, where, data, apply, missing));
}

function bulkValues(model: ContractModel, input: unknown) {
  const values = { ...asInput(input) };
  const arithmetic: Record<string, { operator: string; operand: number }> = {};
  for (const [field, value] of entries(values)) {
    if (own(models[model].fields, field)?.type.codecId !== 'pg/int4@1' || !value || typeof value !== 'object') continue;
    const changes = entries(asInput(value));
    const [operator, operand] = changes[0] ?? [];
    if (changes.length !== 1 || !['increment', 'decrement', 'multiply', 'divide'].includes(operator)) continue;
    if (typeof operand !== 'number' || !Number.isSafeInteger(operand) || (operator === 'divide' && operand === 0)) invalid(field);
    arithmetic[field] = { operator, operand };
    delete values[field];
  }
  const data = modelWrite(model, values, true);
  if (Object.values(data).some((value) => typeof value === 'function')) invalid('updateMany relations');
  if (!Object.keys(arithmetic).length) return data;
  return (row: QueryRow, { fns }: QueryContext) => {
    const result = { ...data };
    for (const [field, { operator, operand }] of Object.entries(arithmetic)) {
      const column = row[field];
      switch (operator) {
        case 'increment': result[field] = fns.raw`${column} + ${operand}`.returns('pg/int4@1'); break;
        case 'decrement': result[field] = fns.raw`${column} - ${operand}`.returns('pg/int4@1'); break;
        case 'multiply': result[field] = fns.raw`${column} * ${operand}`.returns('pg/int4@1'); break;
        case 'divide': result[field] = fns.raw`${column} / CAST(${operand} AS integer)`.returns('pg/int4@1'); break;
      }
    }
    return result;
  };
}

type BulkInput<M extends ContractModel> = ScalarUpdateValues<Contract, ModelName<M>, ModelNamespace<M>> |
  ((row: ModelAccessor<Contract, ModelName<M>, ModelNamespace<M>>, tools: ModelCallbackTools<Contract, ModelName<M>, ModelNamespace<M>>) =>
    ScalarUpdateValues<Contract, ModelName<M>, ModelNamespace<M>>);

export function bulkData<M extends ContractModel>(model: M, data: UpdateDto<NoInfer<M>>) {
  return bulkValues(model, data) as BulkInput<M>;
}

// The generic CRUD route resolves its model at runtime.
export function modelQueries(model: ContractModel, db: Database) {
  modelRef(model);
  function getCollection() {
    return collection(db.orm, model);
  }

  return {
    async findMany(options: Input = {}) {
      const rows = await runPage(model, getCollection(), options, (query) => project(model, query, options).all());
      return rows.map((row) => response(model, row, options));
    },
    async findUnique(options: Input) {
      uniqueCriteria(model, options['where']);
      const root = getCollection();
      const row = await project(model, filter(model, root, options['where']), options).first();
      return row && response(model, row, options);
    },
    async count(options: Input = {}) {
      const root = getCollection();
      return (await filter(model, root, options['where']).aggregate((row) => ({ total: row.count() }))).total;
    },
    async create(options: Input) {
      const root = getCollection();
      const row = await project(model, root, options).create(write(model, asInput(options['data'])));
      return response(model, row, options);
    },
    async update(options: Input) {
      uniqueCriteria(model, options['where']);
      const row = await db.transaction((tx) => lockedUpdate(
        model, tx.orm, options['where'], options['data'],
        (query, values) => project(model, query, options).updateFirst(values),
      ));
      return response(model, row, options);
    },
    async delete(options: Input) {
      uniqueCriteria(model, options['where']);
      const root = getCollection();
      const row = required(await project(model, filter(model, root, options['where']), options).deleteFirst(), model);
      return response(model, row, options);
    },
  };
}

export type { Database };
