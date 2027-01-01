// Build frontend/app-jcm first. All writes belong to the caller's rollback transaction.
const { Test } = require('@nestjs/testing');
const { chromium, expect } = require('@playwright/test');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const auth = require('./browser-auth.cjs');
const { DiscoveryController } = require('./src/lib/discovery.controller.ts');
const { PrismaClientService } = require('@db/prisma-client');

module.exports = async function checkDiscovery(tx, sub, guard) {
  const db = {
    orm: tx.orm,
    raw: tx.raw,
    query: tx.query.bind(tx),
    execute: tx.execute.bind(tx),
    transaction: (fn) => fn(tx),
  };
  const root = path.resolve('dist/apps/frontend/app-jcm/browser');
  const ref = await Test.createTestingModule({
    imports: [
      require('nestjs-i18n').I18nModule.forRoot({
        fallbackLanguage: 'fr',
        loaderOptions: {
          path: path.resolve('apps/backend/nest-app/src/assets/i18n') + '/',
          watch: false,
        },
      }),
    ],
    controllers: [DiscoveryController, ...auth.controllers],
    providers: [{ provide: PrismaClientService, useValue: { db } }],
  }).compile();
  ref.get(DiscoveryController).prisma = { db };
  const login = await auth.prepare(ref, db, sub);
  const app = ref.createNestApplication();
  const token = randomUUID();
  app.use((req, res, next) => {
    if (req.get('x-fixture') !== token) return res.sendStatus(403);
    if (['/auth/login', '/discovery'].includes(req.path))
      return res.sendFile(path.join(root, 'index.html'));
    next();
  });
  app.useStaticAssets(root);
  app.setGlobalPrefix('api');
  app.useGlobalGuards(login.guard, guard);
  let browser;
  try {
    await app.listen(0, '127.0.0.1');
    const origin = await app.getUrl();
    browser = await chromium.launch();
    const page = await browser.newPage({ locale: 'fr-BE' });
    page.setDefaultTimeout(8000);
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue({
            headers: { ...route.request().headers(), 'x-fixture': token },
          })
        : route.abort(),
    );
    await login.login(page, origin, { 'x-fixture': token }, '/discovery');
    const click = (name) =>
      page.getByRole('button', { name, exact: true }).click();
    await click('Ouvrir ma démo');
    await page
      .locator('app-discovery select')
      .selectOption('PREVENTION_ADVISOR');
    await click('Valider la mesure');
    await expect(page.getByText('Valider la mesure')).toHaveCount(0);
    await click('Réinitialiser la démo');
    await click('Confirmer la réinitialisation');
    await expect(page.locator('app-discovery select')).toHaveValue(
      'COMPANY_ADMIN',
    );
    await click('← Mes entreprises');
    const name = randomUUID();
    await page.getByLabel('Raison sociale').fill(name);
    await click('Créer mon entreprise');
    await expect(page.getByRole('heading', { name })).toBeVisible();
  } finally {
    await browser?.close();
    await app.close();
  }
};
