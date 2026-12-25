import { jest } from '@jest/globals';
import { PrismaClientService } from '@db/prisma-client';
import { AccessSessionService } from '../../access-session.service';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { JwtService } from '@nestjs/jwt';
import { AccessTokenGuard } from './access-token.guard';

describe('AccessTokenGuard', () => {
  const config = {
    secret: 'local-unit-test-only',
    issuer: 'test',
    audience: 'test',
    accessTokenTtl: 60,
    refreshTokenTtl: 120,
  };
  const jwt = new JwtService({ secret: config.secret });
  const first = jest.fn<() => Promise<unknown>>().mockResolvedValue({
    id: 'owner',
    email: 'owner@example.test',
    Roles: ['USER'],
    Permissions: [],
    authVersion: 2,
  });
  const where = jest.fn(() => ({ select: () => ({ first }) }));
  const prisma = {
    db: { orm: { public: { User: { where } } } },
  } as unknown as PrismaClientService;
  const sessions = new AccessSessionService(jwt, config, prisma);
  const guard = new AccessTokenGuard(sessions);

  it.each([{ kind: 'refresh', authVersion: 2 }, { kind: 'access' }, {}])(
    'rejects refresh and unversioned claims %j',
    async (claims) => {
      const token = jwt.sign({ sub: 'owner', ...claims }, configOptions());
      await expect(sessions.verify(token)).rejects.toMatchObject({
        status: 401,
      });
    },
  );

  function configOptions() {
    return { issuer: config.issuer, audience: config.audience };
  }

  it('rejects a stale session', async () => {
    first.mockResolvedValueOnce(null);
    const token = jwt.sign(
      { sub: 'owner', kind: 'access', authVersion: 1 },
      configOptions(),
    );
    await expect(sessions.verify(token)).rejects.toMatchObject({ status: 401 });
    expect(where).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'owner', authVersion: 1 }),
    );
  });

  it.each(['http', 'graphql'])(
    'attaches the verified subject to the %s request',
    async (type) => {
      const token = jwt.sign(
        { sub: 'owner', kind: 'access', authVersion: 2, role: ['SUPERADMIN'] },
        { issuer: config.issuer, audience: config.audience },
      );
      const req = { headers: { authorization: 'Bearer ' + token } };
      const context = new ExecutionContextHost(
        type === 'http' ? [req] : [null, {}, { req }, {}],
      );
      context.setType(type);
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(req).toMatchObject({ user: { sub: 'owner', role: ['USER'] } });
    },
  );

  it('rejects GraphQL requests without credentials', async () => {
    const context = new ExecutionContextHost([
      null,
      {},
      { req: { headers: {} } },
      {},
    ]);
    context.setType('graphql');
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: 401,
    });
  });
});
