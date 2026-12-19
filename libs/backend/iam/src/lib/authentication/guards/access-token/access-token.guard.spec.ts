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
  const guard = new AccessTokenGuard(jwt, config);

  it.each(['http', 'graphql'])(
    'attaches the verified subject to the %s request',
    async (type) => {
      const token = jwt.sign(
        { sub: 'owner' },
        { issuer: config.issuer, audience: config.audience },
      );
      const req = { headers: { authorization: 'Bearer ' + token } };
      const context = new ExecutionContextHost(
        type === 'http' ? [req] : [null, {}, { req }, {}],
      );
      context.setType(type);
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(req).toMatchObject({ user: { sub: 'owner' } });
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
