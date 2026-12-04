export function scalarUpdateValue<T>(value: T | { set?: T } | undefined): T | undefined {
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    return (value as { set?: T }).set;
  }
  return value as T | undefined;
}

export function integerUpdateValue(
  operation: number | {
    set?: number;
    increment?: number;
    decrement?: number;
    multiply?: number;
    divide?: number;
  } | undefined,
  current: number,
): number | undefined {
  if (typeof operation === 'number' || operation === undefined) return operation;
  if (operation.set !== undefined) return operation.set;
  if (operation.increment !== undefined) return current + operation.increment;
  if (operation.decrement !== undefined) return current - operation.decrement;
  if (operation.multiply !== undefined) return current * operation.multiply;
  if (operation.divide !== undefined) {
    if (operation.divide === 0) throw new Error('Cannot divide an integer field by zero');
    return Math.trunc(current / operation.divide);
  }
  return undefined;
}

export function toDate(value: string | Date | null | undefined): Date | null | undefined {
  return typeof value === 'string' ? new Date(value) : value;
}
