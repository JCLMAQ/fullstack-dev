import type { PostgresClient } from '@prisma/orm-postgres/runtime';
import type { Contract } from './generated/contract/contract.d';

export async function createPrisma8Client(
  connectionString: string,
): Promise<PostgresClient<Contract>> {
  const [
    { default: postgres },
    { contractFromJson },
    { default: contractJson },
  ] = await Promise.all([
    import('@prisma/orm-postgres/runtime'),
    import('@prisma/orm-postgres/static'),
    import('./generated/contract/contract.json', { with: { type: 'json' } }),
  ]);
  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    url: connectionString,
  });
}
