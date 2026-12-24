/** Backend exports for the Prisma 8 runtime and shared DTOs. */
export * from './index';
export { createPrisma8Client } from './lib/prisma8-client';
export { default as prisma8Contract } from './lib/generated/contract/contract.json';
export type { Contract } from './lib/generated/contract/contract.d';
