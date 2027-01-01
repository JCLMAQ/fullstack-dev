const { randomUUID } = require('node:crypto');
const { Reflector } = require('@nestjs/core');
const { JwtService } = require('@nestjs/jwt');
const { expect } = require('@playwright/test');
const {
  BcryptService,
} = require('../common/src/lib/hashing/bcrypt.service.ts');
const {
  AuthenticationController,
} = require('./src/lib/authentication/authentication.controller.ts');
const {
  AuthenticationService,
} = require('./src/lib/authentication/authentication.service.ts');
const {
  AccessSessionService,
} = require('./src/lib/authentication/access-session.service.ts');
const {
  RefreshTokenIdsStorage,
} = require('./src/lib/authentication/refresh-token-ids.storage/refresh-token-ids.storage.ts');
const {
  OtpAuthenticationService,
} = require('./src/lib/authentication/otp-authentication/otp-authentication.service.ts');
const {
  UserProfileService,
} = require('./src/lib/authentication/user-profile/user-profile.service.ts');
const {
  AccessTokenGuard,
} = require('./src/lib/authentication/guards/access-token/access-token.guard.ts');
const {
  AuthenticationGuard,
} = require('./src/lib/authentication/guards/authentication/authentication.guard.ts');
const {
  UsersController,
} = require('../data-access/users/src/lib/users.controller.ts');
const {
  UsersService,
} = require('../data-access/users/src/lib/users.service.ts');
exports.controllers = [AuthenticationController, UsersController];

exports.prepare = async (moduleRef, db, sub) => {
  const prisma = { db };
  const jwt = new JwtService();
  const config = {
    secret: randomUUID(),
    issuer: 'recette',
    audience: 'recette',
    accessTokenTtl: 120,
    refreshTokenTtl: 600,
  };
  const sessions = new AccessSessionService(jwt, config, prisma);
  const guard = new AuthenticationGuard(
    new Reflector(),
    new AccessTokenGuard(sessions),
    { canActivate: () => false },
  );
  const hash = new BcryptService();
  const password = 'Qa7!' + randomUUID();
  const { email } = await db.orm.public.User.where({ id: sub }).first();
  await db.orm.public.UserSecret.create({
    userId: email,
    pwdHash: await hash.hash(password),
  });
  const otp = new OtpAuthenticationService({}, prisma);
  const authenticationService = new AuthenticationService(
    hash,
    jwt,
    config,
    new RefreshTokenIdsStorage(prisma),
    null,
    otp,
    prisma,
  );
  Object.assign(moduleRef.get(AuthenticationController), {
    authenticationService,
    prisma,
    userProfileService: new UserProfileService(prisma, {}),
  });
  moduleRef.get(UsersController).usersService = new UsersService(prisma);
  return {
    guard,
    async login(page, origin, headers, destination = '/pages/home') {
      const url = origin + '/api/authentication/';
      const profile = (token) =>
        page.request.get(url + 'profile', {
          headers: {
            ...headers,
            ...(token ? { authorization: 'Bearer ' + token } : {}),
          },
        });
      expect((await profile()).status()).toBe(401);
      const wrong = await page.request.post(url + 'sign-in', {
        headers,
        data: { email, password: randomUUID() },
      });
      expect(wrong.status()).toBe(401);
      let leaked = false;
      page.on('console', (message) => {
        if (message.text().includes(password)) leaked = true;
      });
      await page.goto(origin + '/auth/login');
      const field = page.locator('lib-login input[type=password]');
      await expect(field).toHaveValue('');
      await page.locator('lib-login input[type=email]').fill(email);
      await field.fill(password);
      expect((await page.locator('body').innerText()).includes(password)).toBe(
        false,
      );
      const [loaded] = await Promise.all([
        page.waitForResponse(
          (r) => r.url() === url + 'profile' && r.status() === 200,
        ),
        page.locator('lib-login button[mat-flat-button]').click(),
      ]);
      expect((await loaded.json()).user.id).toBe(sub);
      await page.waitForURL(origin + destination);
      expect(leaked).toBe(false);
      const access = await page.evaluate(() =>
        localStorage.getItem('authJwtToken'),
      );
      const refreshToken = await page.evaluate(() =>
        localStorage.getItem('refreshJwtToken'),
      );
      expect(Boolean(access && refreshToken)).toBe(true);
      const authorization = { ...headers, authorization: 'Bearer ' + access };
      return {
        authorization,
        async logout() {
          const refresh = (value) =>
            page.request.post(url + 'refresh-tokens', {
              headers,
              data: { refreshToken: value },
            });
          const renewed = await refresh(refreshToken);
          expect(renewed.ok()).toBe(true);
          const pair = await renewed.json();
          expect((await refresh(refreshToken)).status()).toBe(401);
          expect((await profile(pair.accessToken)).status()).toBe(200);
          await page.goto(origin + '/pages/home');
          await page.locator('button:has(lib-user-avatar)').first().click();
          const [logout] = await Promise.all([
            page.waitForResponse((r) => r.url() === url + 'logout'),
            page.getByRole('menuitem', { name: /Log out/i }).click(),
          ]);
          expect(logout.status()).toBe(200);
          await page.waitForURL('**/auth/login');
          await page.waitForFunction(
            () =>
              !localStorage.getItem('authJwtToken') &&
              !localStorage.getItem('refreshJwtToken'),
          );
          expect((await profile(pair.accessToken)).status()).toBe(401);
          expect((await refresh(pair.refreshToken)).status()).toBe(401);
        },
      };
    },
  };
};
