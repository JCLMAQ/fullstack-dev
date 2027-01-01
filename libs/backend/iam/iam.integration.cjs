// TSX_TSCONFIG_PATH=tsconfig.base.json node --import tsx --test libs/backend/iam/iam.integration.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { JwtService } = require('@nestjs/jwt');
const { generate, generateSecret } = require('otplib');
const {
  AccessSessionService,
} = require('./src/lib/authentication/access-session.service.ts');
const {
  AuthenticationService,
} = require('./src/lib/authentication/authentication.service.ts');
const {
  RefreshTokenIdsStorage,
} = require('./src/lib/authentication/refresh-token-ids.storage/refresh-token-ids.storage.ts');
const {
  OtpAuthenticationService,
} = require('./src/lib/authentication/otp-authentication/otp-authentication.service.ts');
const {
  CompanyBrandingController,
} = require('./src/lib/company-branding.controller.ts');
const { Reflector } = require('@nestjs/core');
const {
  ExecutionContextHost,
} = require('@nestjs/core/helpers/execution-context-host');
const {
  CompanyAccessGuard,
  CompanyAccess,
} = require('./src/lib/authorization/company-access.ts');
const {
  createPrisma8Client,
} = require('../../prisma/src/lib/prisma8-client.ts');
require('@dotenvx/dotenvx').config({ quiet: true });

test('Company grants are isolated, scoped and revocable', async () => {
  const url = process.env.DATABASE_URL;
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname),
  );
  const client = await createPrisma8Client(url);
  const rollback = new Error('test rollback');
  try {
    await assert.rejects(
      client.transaction(async (db) => {
        const { iam, organization, public: shared } = db.orm;
        const email = randomUUID() + '@example.test';
        const { id: sub } = await shared.User.create({ email });
        const { id: companyId } = await shared.Organization.create({
          name: randomUUID(),
          emailITAdmin: email,
        });
        await organization.Company.create({
          id: companyId,
          code: randomUUID(),
          legalName: companyId,
        });
        const { id: typeId } = await organization.StructureType.create({
          companyId,
          code: 'TYPE',
          name: 'Test',
        });
        const parent = await organization.Structure.create({
          companyId,
          typeId,
          name: 'Parent',
          code: 'P',
        });
        const child = await organization.Structure.create({
          companyId,
          typeId,
          name: 'Child',
          code: 'C',
          parentId: parent.id,
        });
        const { id: membershipId } = await iam.Membership.create({
          companyId,
          userId: sub,
          kind: 'INTERNAL',
          status: 'ACTIVE',
        });
        const { id: roleId } = await iam.Role.create({
          companyId,
          name: 'Manager',
          code: 'MANAGER',
          level: 'COMPANY',
        });
        const code = randomUUID();
        const { id: permissionId } = await iam.Permission.create({
          code,
          context: 'COMPANY',
        });
        await iam.RolePermission.create({ companyId, roleId, permissionId });
        const { id } = await iam.RoleAssignment.create({
          companyId,
          roleId,
          membershipId,
          grantedById: sub,
          scope: 'SUBTREE',
          structureId: parent.id,
        });

        const guard = new CompanyAccessGuard(new Reflector(), { db });
        async function allowed(
          params = {},
          requirements = { roles: ['MANAGER'], permissions: [code] },
        ) {
          class Controller {}
          CompanyAccess(requirements)(Controller);
          const request = {
            params: { companyId, ...params },
            user: { sub, role: ['SUPERADMIN'] },
          };
          return guard.canActivate(
            new ExecutionContextHost([request], Controller, () => undefined),
          );
        }

        // Exercise the real route metadata and writes inside the rollback fixture.
        const branding = new CompanyBrandingController({
          db: {
            orm: db.orm,
            raw: db.raw,
            query: db.query.bind(db),
            transaction: (fn) => fn(db),
          },
        });
        const user = { sub };
        const access = (method, target = companyId) =>
          guard.canActivate(
            new ExecutionContextHost(
              [{ params: { companyId: target }, user }],
              CompanyBrandingController,
              branding[method],
            ),
          );
        assert.deepEqual(await branding.list(user), [
          { id: companyId, name: companyId },
        ]);
        assert.equal(await access('read'), true);
        assert.equal(await access('read', randomUUID()), false);
        assert.equal(await access('save'), false);
        assert.deepEqual(await branding.read(user, companyId), {
          logo: null,
          theme: null,
          canEdit: false,
        });
        assert.equal(await allowed(), false);
        assert.equal(await allowed({ companyId: randomUUID() }, {}), false);
        assert.equal(await allowed({ structureId: child.id }), true);
        assert.equal(
          await allowed(
            { structureId: parent.id },
            { permissions: ['missing'] },
          ),
          false,
        );
        const assignment = iam.RoleAssignment.where({ id });
        await assignment.updateAndCount({ scope: 'STRUCTURE' });
        assert.equal(await allowed({ structureId: child.id }), false);
        assert.equal(await allowed({ structureId: parent.id }), true);
        await assignment.updateAndCount({ scope: 'SELF', structureId: null });
        assert.equal(await allowed({ userId: randomUUID() }), false);
        assert.equal(await allowed({ userId: sub }), true);
        await assignment.updateAndCount({ scope: 'COMPANY' });
        assert.equal(await allowed(), true);
        const update =
          (await iam.Permission.where({
            code: 'company.update',
            context: 'COMPANY',
          }).first()) ??
          (await iam.Permission.create({
            code: 'company.update',
            context: 'COMPANY',
          }));
        await iam.RolePermission.create({
          companyId,
          roleId,
          permissionId: update.id,
        });
        assert.equal(await access('save'), true);
        const palette = {
          baseId: 'red',
          primary: '#abc',
          primaryLight: '#fff',
          primaryDark: '#000',
          background: '#fff',
          ripple: '#abc1',
          error: '#c00',
        };
        const theme = { color: 'easy', light: palette, dark: palette };
        const logo =
          'data:image/png;base64,' +
          (
            await require('sharp')({
              create: { width: 8, height: 8, channels: 3, background: 'blue' },
            })
              .png()
              .toBuffer()
          ).toString('base64');
        const saved = await branding.save(user, companyId, { theme, logo });
        assert.match(saved.logo, /^data:image\/webp;base64,/);
        assert.deepEqual(await branding.read(user, companyId), saved);
        await branding.save(user, companyId, { logo: null, theme: null });
        assert.deepEqual(await branding.read(user, companyId), {
          logo: null,
          theme: null,
          canEdit: true,
        });
        await assignment.updateAndCount({
          validFrom: new Date(Date.now() + 60000),
        });
        assert.equal(await allowed(), false);
        await assignment.updateAndCount({
          validFrom: new Date(Date.now() - 60000),
          validUntil: new Date(Date.now() - 30000),
        });
        assert.equal(await allowed(), false);
        await assignment.updateAndCount({
          validUntil: null,
          revokedAt: new Date(),
        });
        assert.equal(await allowed(), false);
        await iam.Membership.where({ id: membershipId }).updateAndCount({
          status: 'SUSPENDED',
        });
        assert.equal(await allowed({}, {}), false);
        const prisma = { db };
        const otp = new OtpAuthenticationService({}, prisma);
        const secret = generateSecret();
        await shared.UserSecret.create({ userId: email, pwdHash: 'test' });
        const jwt = new JwtService();
        const config = {
          secret: randomUUID(),
          issuer: 'test',
          audience: 'test',
          accessTokenTtl: 60,
          refreshTokenTtl: 120,
        };
        const sessions = new AccessSessionService(jwt, config, prisma);
        const auth = new AuthenticationService(
          { compare: async () => true },
          jwt,
          config,
          new RefreshTokenIdsStorage(prisma),
          null,
          otp,
          prisma,
        );
        const initial = await auth.signIn({ email });
        await otp.enableTfaForUser(sub, 0, secret);
        await assert.rejects(sessions.verify(initial.accessToken), {
          status: 401,
        });
        await assert.rejects(auth.signIn({ email, tfaCode: 'invalid' }), {
          status: 401,
        });
        const tfaCode = await generate({ secret });
        const signed = await auth.signIn({ email, tfaCode });
        await assert.rejects(auth.signIn({ email, tfaCode }), { status: 401 });
        await assert.rejects(sessions.verify(signed.refreshToken), {
          status: 401,
        });
        const refreshed = await auth.refreshTokens(signed);
        await assert.rejects(auth.refreshTokens(signed), { status: 401 });
        assert.equal((await sessions.verify(refreshed.accessToken)).sub, sub);
        await auth.logout(sub);
        await assert.rejects(sessions.verify(refreshed.accessToken), {
          status: 401,
        });
        await assert.rejects(auth.refreshTokens(refreshed), { status: 401 });
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    await client.close();
  }
});

test('Discovery keeps company grants and invitations bound to their owners', async () => {
  const { DiscoveryController } = require('./src/lib/discovery.controller.ts');
  const {
    seedEntrepriseMgtCatalog,
  } = require('../../prisma/src/lib/seed/factories/entreprise-mgt-catalog.ts');
  const url = process.env.DATABASE_URL;
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname),
  );
  const client = await createPrisma8Client(url);
  const rollback = new Error('test rollback');
  try {
    await assert.rejects(
      client.transaction(async (db) => {
        await seedEntrepriseMgtCatalog(db.orm);
        const controller = new DiscoveryController({
          db: {
            raw: db.raw,
            query: db.query.bind(db),
            transaction: (fn) => fn(db),
          },
        });
        async function account() {
          const email = randomUUID() + '@example.test';
          const { id: sub } = await db.orm.public.User.create({ email });
          return { sub, email };
        }
        const founder = await account();
        const worker = await account();
        const stranger = await account();
        const { companyId } = await controller.create(founder, {
          name: randomUUID(),
        });
        assert.equal((await controller.list(founder)).companies[0].admin, true);
        const guard = new CompanyAccessGuard(new Reflector(), { db });
        if (process.env.DISCOVERY_BROWSER === '1') {
          await require('./discovery-browser.cjs')(db, (await account()).sub, guard);
        }
        const canInvite = (user) =>
          guard.canActivate(
            new ExecutionContextHost(
              [{ params: { companyId }, user }],
              DiscoveryController,
              controller.invite,
            ),
          );
        assert.equal(await canInvite(founder), true);
        assert.equal(await canInvite(stranger), false);
        await controller.invite(founder, companyId, { email: worker.email });
        const [pending] = (await controller.list(worker)).companies;
        assert.equal(pending.status, 'INVITED');
        assert.deepEqual((await controller.list(stranger)).companies, []);
        await assert.rejects(controller.accept(stranger, pending.id), {
          status: 404,
        });
        await controller.accept(worker, pending.id);
        await assert.rejects(controller.accept(worker, pending.id), {
          status: 404,
        });
        assert.equal(
          (await controller.list(worker)).companies[0].status,
          'ACTIVE',
        );
        assert.equal(await canInvite(worker), false);
        const linked = await db.orm.public.User.where({ id: worker.sub })
          .include('Orgs')
          .first();
        assert.equal(linked.Orgs[0].id, companyId);
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    await client.close();
  }
});
