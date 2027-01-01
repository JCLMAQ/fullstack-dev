import { execFileSync } from 'node:child_process';
import pg from 'pg';

const connectionString = process.env.DATABASE_URL;
const url = new URL(connectionString);
if (
  process.env.NODE_ENV === 'production' ||
  !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
) {
  throw new Error('db:start est réservé aux bases locales de démonstration.');
}

function run(script, ...args) {
  execFileSync('pnpm', ['run', script, ...args], { stdio: 'inherit' });
}

async function connect() {
  const client = new pg.Client({ connectionString });
  await client.connect();
  return client;
}

const db = await connect().catch((error) => {
  if (error.code !== 'ECONNREFUSED') throw error;
  run('db:docker:up', '--wait');
  return connect();
});

try {
  run('start:prisma');
  run('db:verify');

  const { rows: [state] } = await db.query(`
    SELECT EXISTS (SELECT FROM public."ConfigParam") AS params,
           EXISTS (SELECT FROM public."Language") AS languages,
           EXISTS (SELECT FROM public."User") OR
           EXISTS (SELECT FROM public."Organization") AS populated
  `);
  if (!state.params && !state.languages) {
    run('seed-param');
  } else if (!state.params || !state.languages) {
    throw new Error('Paramètres ou langues manquants. Vérifiez la base avant de poursuivre.');
  }
  run('seed-dictionaries');
  if (state.populated) {
    console.log('Comptes ou organisations existants, seed-complete ignoré.');
  } else {
    run('seed-complete');
  }
  run('seed-verify');
} finally {
  await db.end();
}
