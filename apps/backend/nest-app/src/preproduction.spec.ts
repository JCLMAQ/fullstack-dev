import { preproductionErrors } from './preproduction';
import { randomUUID } from 'node:crypto';
const env = {
  RISK_MGT_STAGE: 'preproduction',
  NODE_ENV: 'test',
  API_FRONTEND_URL: 'https://demo.example.test',
  DATABASE_URL: 'postgresql://localhost/risk_preprod',
  JWT_SECRET: randomUUID(),
  JWT_TOKEN_ISSUER: 'issuer',
  JWT_TOKEN_AUDIENCE: 'app',
  JWT_ACCESS_TOKEN_TTL: '900',
  JWT_REFRESH_TOKEN_TTL: '3600',
  BILLING_PAYMENT_MODE: 'LOCAL',
  BILLING_EMAIL_ENABLED: 'false',
  PREPROD_SMTP_PORT: '1025',
};
it('accepte la simulation isolée sans clés Stripe', () =>
  expect(preproductionErrors(env)).toEqual([]));
it('exige la clé de test et la signature en mode hébergé', () => {
  const hosted = { ...env, BILLING_PAYMENT_MODE: 'STRIPE_TEST' };
  expect(preproductionErrors(hosted)).toEqual([
    'STRIPE_TEST_SECRET_KEY',
    'STRIPE_TEST_WEBHOOK_SECRET',
  ]);
  expect(
    preproductionErrors({
      ...hosted,
      STRIPE_TEST_SECRET_KEY: 'sk_test_example',
      STRIPE_TEST_WEBHOOK_SECRET: 'whsec_example',
    }),
  ).toEqual([]);
});
it('refuse les configurations incompatibles sans divulguer leurs valeurs', () => {
  const invalid = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://localhost/main',
    JWT_SECRET: 'short',
    JWT_ACCESS_TOKEN_TTL: '0',
    PREPROD_SMTP_PORT: '25',
    API_FRONTEND_URL: 'http://example.test',
    STRIPE_TEST_SECRET_KEY: 'sk_live_fake',
    NEST_SERVER_SWAGGER_ENABLE: '1',
  };
  for (const [key, value] of Object.entries(invalid))
    expect(preproductionErrors({ ...env, [key]: value })).toContain(key);
});
