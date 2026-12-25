/** Backend exports for the Prisma 8 runtime and shared DTOs. */
export * from './index';
export { createPrisma8Client, prisma8Contract } from './lib/prisma8-client';
export type { Contract } from './lib/generated/contract/contract.d';
