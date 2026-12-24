import { createPrisma8Client } from '../prisma8-client';
import { seedEntrepriseMgtCatalog } from './factories/entreprise-mgt-catalog';

async function main() {
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL manquante');
  const db = await createPrisma8Client(url);
  try {
    await db.transaction(({ orm }) => seedEntrepriseMgtCatalog(orm));
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
