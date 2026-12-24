import type { createPrisma8Client } from '../prisma8-client';

type SeedClient = Awaited<ReturnType<typeof createPrisma8Client>>;
export type SeedNamespaces = SeedClient['orm'];
export type SeedOrm = SeedNamespaces['public'];
