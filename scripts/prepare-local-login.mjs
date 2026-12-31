import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const app = process.argv[2];
if (!['app-admin', 'app-jcm'].includes(app)) throw new Error('Application inconnue');
const admin = app === 'app-admin';
const variables = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {};
const email = admin ? 'adminuser@test.be' : 'user1@test.be';
const password = variables[admin ? 'DEV_ADMIN_PASSWORD' : 'DEV_USER_PASSWORD'] ?? '';

// Only the development server replaces the empty defaults with this module.
mkdirSync('tmp/local-login', { recursive: true, mode: 0o700 });
writeFileSync(
  `tmp/local-login/${app}.ts`,
  `export const loginDefaults = ${JSON.stringify({ email, password })};\n`,
  { mode: 0o600 },
);
