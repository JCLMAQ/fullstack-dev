import type { createPrisma8Client } from '../prisma8-client';

export type SeedOrm = Awaited<
  ReturnType<typeof createPrisma8Client>
>['orm']['public'];
