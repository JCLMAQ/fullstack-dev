import postgres, { type PostgresClient } from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './generated/contract/contract.d';
import prisma8Contract from './generated/contract/contract.json';

export { prisma8Contract };

const contract = contractFromJson<Contract>(prisma8Contract);

export async function createPrisma8Client(
  connectionString: string,
): Promise<PostgresClient<Contract>> {
  return postgres({ contract, url: connectionString });
}
