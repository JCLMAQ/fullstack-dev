import { and, not, or, type Condition as SqlCondition } from '@prisma/orm-postgres/orm-client';
import type { Contract } from '../../../../prisma/src/lib/generated/contract/contract.d';

export type Condition = SqlCondition<Contract>;

type Scalar = string | number | boolean | Date | null;
type ScalarType = 'string' | 'number' | 'boolean' | 'date';
type Column = {
  eq(value: Scalar): Condition;
  lt(value: Scalar): Condition;
  lte(value: Scalar): Condition;
  gt(value: Scalar): Condition;
  gte(value: Scalar): Condition;
  in(values: Scalar[]): Condition;
  like(value: string): Condition;
  ilike(value: string): Condition;
  isNull(): Condition;
  isNotNull(): Condition;
};

function readValue(field: string, type: ScalarType, input: unknown): Scalar {
  if (input === null) return null;
  switch (type) {
    case 'date': {
      const value = typeof input === 'string' ? new Date(input) : input;
      if (value instanceof Date && Number.isFinite(value.getTime())) return value;
      break;
    }
    case 'number':
      if (typeof input === 'number' && Number.isInteger(input)) return input;
      break;
    case 'boolean':
      if (typeof input === 'boolean') return input;
      break;
    case 'string':
      if (typeof input === 'string') return input;
      break;
  }
  throw new Error(`Invalid value for field ${field}`);
}

function columnFilter(column: Column, field: string, type: ScalarType, input: unknown, insensitive = false): Condition[] {
  if (input === undefined) return [];
  if (input === null || typeof input !== 'object' || input instanceof Date) {
    const value = readValue(field, type, input);
    if (value === null) return [column.isNull()];
    if (insensitive && typeof value === 'string') {
      return [column.ilike(value.replace(/[\\%_]/g, '\\$&'))];
    }
    return [column.eq(value)];
  }

  const entries = Object.entries(input);
  const mode = entries.find(([key]) => key === 'mode')?.[1];
  const ignoreCase = mode === undefined ? insensitive : mode === 'insensitive';
  const clauses: Condition[] = [];

  for (const [operator, operand] of entries) {
    if (operand === undefined || operator === 'mode') continue;
    switch (operator) {
      case 'equals':
        clauses.push(...columnFilter(column, field, type, operand, ignoreCase));
        break;
      case 'not': {
        const inner = columnFilter(column, field, type, operand, ignoreCase);
        if (inner.length) clauses.push(not(and(...inner)));
        break;
      }
      case 'in':
      case 'notIn': {
        if (!Array.isArray(operand)) throw new Error(`Invalid ${operator} filter for ${field}`);
        const values = operand.map((value) => readValue(field, type, value));
        if (!values.length) {
          if (operator === 'in') clauses.push(or());
          break;
        }
        const predicate = ignoreCase
          ? or(...values.flatMap((value) => columnFilter(column, field, type, value, true)))
          : column.in(values);
        clauses.push(operator === 'in' ? predicate : not(predicate));
        break;
      }
      case 'lt':
      case 'lte':
      case 'gt':
      case 'gte':
        clauses.push(column[operator](readValue(field, type, operand)));
        break;
      case 'contains':
      case 'startsWith':
      case 'endsWith': {
        const value = readValue(field, type, operand);
        if (typeof value !== 'string') throw new Error(`Invalid text filter for ${field}`);
        const pattern = `${operator === 'startsWith' ? '' : '%'}${value}${operator === 'endsWith' ? '' : '%'}`;
        clauses.push(ignoreCase ? column.ilike(pattern) : column.like(pattern));
        break;
      }
      default:
        throw new Error(`Unsupported scalar filter: ${operator}`);
    }
  }
  return clauses;
}

export function createScalarFilters<Field extends string>(fields: Record<Field, ScalarType>) {
  function field(name: string): Field {
    if (!Object.prototype.hasOwnProperty.call(fields, name)) {
      throw new Error(`Invalid filter field: ${name}`);
    }
    return name as Field;
  }

  function filters(row: unknown, where: unknown = {}): Condition[] {
    if (typeof where !== 'object' || where === null || Array.isArray(where)) {
      throw new Error('Expected a filter object');
    }
    const columns = row as Record<Field, Column>;
    const clauses: Condition[] = [];

    for (const [key, value] of Object.entries(where)) {
      if (value === undefined) continue;
      if (key === 'AND' || key === 'OR' || key === 'NOT') {
        const terms = Array.isArray(value) ? value : [value];
        const predicates = terms.map((term) => filters(row, term)).filter((term) => term.length);
        if (key === 'OR') {
          clauses.push(or(...predicates.map((term) => and(...term))));
        } else {
          for (const term of predicates) clauses.push(key === 'NOT' ? not(and(...term)) : and(...term));
        }
      } else {
        const name = field(key);
        clauses.push(...columnFilter(columns[name], name, fields[name], value));
      }
    }
    return clauses;
  }

  return { field, filters };
}

export function atOrAfterCursor<Field extends string>(
  row: unknown,
  anchor: Record<Field, Scalar>,
  order: ReadonlyArray<{ field: Field; direction: 'asc' | 'desc'; nulls: 'first' | 'last' }>,
): Condition {
  const columns = row as Record<Field, Column>;
  const preceding: Condition[] = [];
  const alternatives: Condition[] = [];
  for (const { field, direction, nulls } of order) {
    const column = columns[field];
    const value = anchor[field];
    if (value === null) {
      if (nulls === 'first') alternatives.push(and(...preceding, column.isNotNull()));
      preceding.push(column.isNull());
    } else {
      const followingBoolean = direction === 'asc';
      const after = typeof value === 'boolean'
        ? value === followingBoolean ? or() : column.eq(followingBoolean)
        : column[direction === 'asc' ? 'gt' : 'lt'](value);
      alternatives.push(and(...preceding, nulls === 'last'
        ? or(after, column.isNull())
        : after));
      preceding.push(column.eq(value));
    }
  }
  return or(...alternatives, and(...preceding));
}
