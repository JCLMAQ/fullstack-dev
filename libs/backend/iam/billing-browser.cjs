const { BillingInbox } = require('./src/lib/billing-inbox.ts');
// Disposable test database only. Authenticate the fixture through Angular and the real
// company guard, platform permissions, controller and database transactions.
const auth = require('./browser-auth.cjs');
const { PaymentWorker } = require('./src/lib/payment-worker.ts');
const { Test } = require('@nestjs/testing');
const { chromium, expect } = require('@playwright/test');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { BillingController } = require('./src/lib/billing.controller.ts');
const { PrismaClientService } = require('@db/prisma-client');

module.exports = async function browserCheck(db, guard, user, roleId, doc) {
  const root = path.resolve('dist/apps/frontend/app-jcm/browser');
  const moduleRef = await Test.createTestingModule({
    imports: [
      require('nestjs-i18n').I18nModule.forRoot({
        fallbackLanguage: 'fr',
        loaderOptions: {
          path: path.resolve('apps/backend/nest-app/src/assets/i18n') + '/',
          watch: false,
        },
        resolvers: [require('nestjs-i18n').AcceptLanguageResolver],
      }),
    ],
    controllers: [BillingController, BillingInbox, ...auth.controllers],
    providers: [{ provide: PrismaClientService, useValue: { db } }],
  }).compile();
  // tsx may omit constructor metadata.
  moduleRef.get(BillingInbox).prisma = { db };
  moduleRef.get(BillingController).prisma = { db };
  const login = await auth.prepare(moduleRef, db, user.sub);
  const app = moduleRef.createNestApplication();
  const token = randomUUID();
  const { companyId } = user.companyAccess;
  const overview = '/company/' + companyId + '/billing/overview';
  const platform = '/platform/billing/invoices';
  app.use((req, res, next) => {
    if (req.get('x-fixture') !== token) return res.sendStatus(403);
    if ([overview, platform, '/auth/login', '/pages/home'].includes(req.path))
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
    browser = await chromium.launch({
      executablePath: process.env.BILLING_CHROMIUM,
    });
    const page = await browser.newPage({ locale: 'fr-BE' });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400 && r.url().includes('billing'))
        console.warn(r.status(), r.url());
    });
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue({
            headers: { ...route.request().headers(), 'x-fixture': token },
          })
        : route.abort(),
    );
    const invoice = page
      .locator('mat-expansion-panel')
      .filter({
        has: page
          .locator('mat-expansion-panel-header')
          .filter({ hasText: doc.number }),
      });
    const open = async (route) => {
      await page.goto(origin + route);
      await invoice.locator('mat-expansion-panel-header').first().click();
    };
    const click = async (name) => invoice.getByRole('button', { name }).click();
    try {
      const session = await login.login(page, origin, { 'x-fixture': token });
      await open(overview);
      await expect(invoice.getByText('Simuler un refus')).toHaveCount(0);
      const denied = await page.request.post(
        origin +
          '/api/companies/' +
          companyId +
          '/billing/payments/' +
          doc.invoiceId,
        {
          headers: session.authorization,
          data: {
            requestId: randomUUID(),
            expectedCents: doc.grossCents,
            scenario: 'SUCCESS',
          },
        },
      );
      expect(denied.status()).toBe(403);
      const permission = await db.orm.iam.Permission.where({
        code: 'invoice.pay',
      }).first();
      await db.orm.iam.RolePermission.create({
        companyId,
        roleId,
        permissionId: permission.id,
      });
      await open(overview);
      await click('Simuler un refus');
      await expect(invoice.getByText(/Paiement .*Refusé/)).toBeVisible();
      // The renewed invoice inherited the zero-day policy. Advance the fixture
      // past its due date and exercise the same sweep used by NestJS.
      const fiscal = db.orm.billing.FiscalDocument.where({
        number: doc.number,
        companyId,
      });
      await fiscal.updateAndCount({
        dueAt: new Date(Date.now() - 2 * 86400000),
      });
      const worker = new PaymentWorker({ db });
      await worker.runOnce();
      await worker.runOnce();
      const subscription = () =>
        db.orm.billing.Subscription.where({ companyId }).first();
      expect((await subscription()).status).toBe('SUSPENDED');
      await open(overview);
      await expect(
        page.getByText(/Accès métier suspendu/).first(),
      ).toBeVisible();
      await click('Simuler un paiement accepté');
      await expect(invoice.locator('.settlement h3')).toContainText('Soldé');
      expect((await subscription()).status).toBe('ACTIVE');
      await fiscal.updateAndCount({ dueAt: doc.dueAt });
      await open(platform);
      await invoice.getByLabel('Montant à créditer').fill('1,00');
      await invoice.getByLabel('Motif').fill('Recette 1.2');
      await click('Émettre une note de crédit');
      await expect(invoice.getByLabel('Remboursement TVAC')).toHaveValue(
        '1.21',
      );
      await click('Simuler le remboursement');
      await expect(invoice.locator('.settlement h3')).toContainText('Soldé');
      await open(overview);
      await expect(invoice.getByText(/Remboursement .*Confirmé/)).toBeVisible();
      await expect(
        invoice.getByText('Simuler un paiement accepté'),
      ).toHaveCount(0);
      const attempts = await db.orm.billing.PaymentAttempt.where({
        companyId,
        invoiceId: doc.invoiceId,
      }).all();
      expect(attempts).toHaveLength(3);
      expect(
        attempts
          .filter((a) => a.status === 'SUCCEEDED')
          .map((a) => (a.kind === 'PAY' ? a.amountCents : -a.amountCents))
          .sort((a, b) => a - b),
      ).toEqual([-121, doc.grossCents]);
      await session.logout();
      expect(errors).toEqual([]);
    } catch (e) {
      console.error('Parcours interrompu', new URL(page.url()).pathname);
      throw e;
    }
  } finally {
    await browser?.close();
    await app.close();
  }
};
