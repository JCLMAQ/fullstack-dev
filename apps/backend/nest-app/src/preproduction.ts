// Shared by the deployment check and Nest bootstrap. Never include secret
// values in diagnostics.
export function preproductionErrors(env: NodeJS.ProcessEnv): string[] {
  const errors: string[] = [];
  const check = (ok: unknown, key: string) => {
    if (!ok) errors.push(key);
  };
  check(env['RISK_MGT_STAGE'] === 'preproduction', 'RISK_MGT_STAGE');
  check(env['NODE_ENV'] === 'test', 'NODE_ENV');
  check(
    env['NEST_SERVER_SWAGGER_ENABLE'] !== '1',
    'NEST_SERVER_SWAGGER_ENABLE',
  );
  check(!env['API_FRONTEND_URL_IP'], 'API_FRONTEND_URL_IP');
  try {
    const url = new URL(env['API_FRONTEND_URL'] ?? '');
    check(
      url.protocol === 'https:' && url.origin === env['API_FRONTEND_URL'],
      'API_FRONTEND_URL',
    );
  } catch {
    errors.push('API_FRONTEND_URL');
  }
  try {
    const db = new URL(env['DATABASE_URL'] ?? '');
    check(
      ['postgres:', 'postgresql:'].includes(db.protocol) &&
        !!db.hostname &&
        /^\/[a-z0-9_]+_(preprod|test)$/i.test(db.pathname),
      'DATABASE_URL',
    );
  } catch {
    errors.push('DATABASE_URL');
  }
  check((env['JWT_SECRET']?.trim().length ?? 0) >= 32, 'JWT_SECRET');
  for (const key of ['JWT_TOKEN_ISSUER', 'JWT_TOKEN_AUDIENCE'])
    check(env[key]?.trim(), key);
  const ttl = Number(env['JWT_ACCESS_TOKEN_TTL']);
  const refresh = Number(env['JWT_REFRESH_TOKEN_TTL']);
  check(
    /^\d+$/.test(env['JWT_ACCESS_TOKEN_TTL'] ?? '') &&
      Number.isSafeInteger(ttl) &&
      ttl > 0,
    'JWT_ACCESS_TOKEN_TTL',
  );
  check(
    /^\d+$/.test(env['JWT_REFRESH_TOKEN_TTL'] ?? '') &&
      Number.isSafeInteger(refresh) &&
      refresh > ttl,
    'JWT_REFRESH_TOKEN_TTL',
  );
  check(
    ['true', 'false'].includes(env['BILLING_EMAIL_ENABLED'] ?? ''),
    'BILLING_EMAIL_ENABLED',
  );
  const port = Number(env['PREPROD_SMTP_PORT']);
  check(
    Number.isInteger(port) && port >= 1024 && port <= 65535,
    'PREPROD_SMTP_PORT',
  );
  const mode = env['BILLING_PAYMENT_MODE'];
  check(mode === 'LOCAL' || mode === 'STRIPE_TEST', 'BILLING_PAYMENT_MODE');
  check(
    !env['STRIPE_SECRET_KEY'] && !env['STRIPE_LIVE_SECRET_KEY'],
    'STRIPE_SECRET_KEY',
  );
  if (mode === 'STRIPE_TEST' || env['STRIPE_TEST_SECRET_KEY'])
    check(
      /^sk_test_[a-zA-Z0-9]+$/.test(env['STRIPE_TEST_SECRET_KEY'] ?? ''),
      'STRIPE_TEST_SECRET_KEY',
    );
  if (mode === 'STRIPE_TEST')
    check(
      /^whsec_\S+$/.test(env['STRIPE_TEST_WEBHOOK_SECRET'] ?? ''),
      'STRIPE_TEST_WEBHOOK_SECRET',
    );
  return errors;
}
export function assertPreproduction(env: NodeJS.ProcessEnv) {
  const errors = preproductionErrors(env);
  if (errors.length)
    throw new Error(
      'Configuration de préproduction invalide — ' + errors.join(', '),
    );
}
