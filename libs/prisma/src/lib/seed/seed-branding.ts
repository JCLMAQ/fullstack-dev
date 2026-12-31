import { createPrisma8Client } from '../prisma8-client';
import { seedCompanyBranding } from './factories/entreprise-mgt-branding';

async function main() {
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL manquante');
  const db = await createPrisma8Client(url);
  try {
    const created = await db.transaction(async ({ orm }) => {
      const companies = await orm.organization.Company.where((c) =>
        c.code.like('DEMO-%'),
      )
        .select('id', 'code')
        .all();
      let count = 0;
      for (const company of companies) {
        if (await seedCompanyBranding(orm, company)) count++;
      }
      return count;
    });
    console.log('Identités visuelles de démonstration ajoutées :', created);
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
