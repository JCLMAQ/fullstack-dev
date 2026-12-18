/** PostgreSQL uniqueness violation, including wrapped Prisma 8 driver errors. */
export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value['code'] === '23505' || value['code'] === 'P2002' ||
    value['sqlState'] === '23505' ||
    (value['meta'] !== value && isUniqueViolation(value['meta'])) ||
    (value['cause'] !== value && isUniqueViolation(value['cause']));
}
