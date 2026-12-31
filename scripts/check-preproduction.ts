import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { preproductionErrors } from '../apps/backend/nest-app/src/preproduction';
const errors = preproductionErrors(process.env);
const root = 'dist/apps/frontend/app-jcm/browser';
if (
  !existsSync(join(root, 'index.html')) ||
  !existsSync('dist/apps/backend/nest-app/main.js')
)
  errors.push('compilations Angular et NestJS requises');
if (existsSync(root)) {
  const names = [
    'API_SECRET',
    'JWT_SECRET',
    'DATABASE_URL',
    'EMAIL_NOREPLY_PWD',
    'STRIPE_TEST_SECRET_KEY',
    'STRIPE_TEST_WEBHOOK_SECRET',
  ];
  const secrets = names
    .map((name) => process.env[name])
    .filter((s): s is string => !!s && s.length >= 8);
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!/\.(js|html|map|json)$/.test(file)) continue;
    const contents = readFileSync(join(root, file), 'utf8');
    if (
      [...names, ...secrets].some((s) => contents.includes(s)) ||
      /\b(?:sk_live|sk_test|whsec)_[A-Za-z0-9]{12,}/.test(contents)
    )
      errors.push('donnée serveur dans ' + file);
  }
}
if (errors.length) {
  console.error('Configuration manquante ou invalide — ' + errors.join(', '));
  process.exitCode = 1;
} else
  console.log(
    'Configuration et fichiers de préproduction vérifiés. Aucun service contacté.',
  );
