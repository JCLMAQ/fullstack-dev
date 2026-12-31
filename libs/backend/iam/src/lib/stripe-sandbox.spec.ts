import Stripe from 'stripe';
import type { PaymentAttempt } from '@db/prisma';
import { checkoutResult, paymentMode, verifyEvent } from './stripe-sandbox';

const env = process.env;
beforeEach(() => {
  process.env = {
    ...env,
    NODE_ENV: 'test',
    BILLING_PAYMENT_MODE: 'STRIPE_TEST',
    STRIPE_TEST_SECRET_KEY: 'sk_test_fake',
    STRIPE_TEST_WEBHOOK_SECRET: 'whsec_fake',
  };
});
afterEach(() => {
  process.env = env;
});

it('bloque la production et les clés réelles', () => {
  expect(paymentMode()).toBe('STRIPE_TEST');
  process.env['NODE_ENV'] = 'production';
  expect(paymentMode()).toBe('OFF');
  process.env['NODE_ENV'] = 'development';
  process.env['STRIPE_TEST_SECRET_KEY'] = 'sk_live_fake';
  expect(paymentMode()).toBe('OFF');
});
it('exige un événement de test signé sur le corps original', () => {
  const sdk = new Stripe('sk_test_fake');
  for (const livemode of [false, true]) {
    const payload = JSON.stringify({
      id: 'evt_test',
      livemode,
      type: 'checkout.session.completed',
      data: { object: { metadata: { riskAttempt: 'a' } } },
    });
    const signature = sdk.webhooks.generateTestHeaderString({
      payload,
      secret: 'whsec_fake',
    });
    const read = () => verifyEvent(Buffer.from(payload), signature);
    if (livemode) expect(read).toThrow();
    else expect(read().attemptId).toBe('a');
    expect(() => verifyEvent(Buffer.from(payload + ' '), signature)).toThrow();
  }
});
it('vérifie la session, le montant réellement reçu et le règlement différé', () => {
  const a = {
    id: 'a',
    amountCents: 1210,
    providerId: 'cs_test_x',
  } as PaymentAttempt;
  const intent = {
    id: 'pi_test',
    livemode: false,
    amount_received: 1210,
    currency: 'eur',
    status: 'succeeded',
  };
  const read = (changes: object = {}) =>
    checkoutResult(a, {
      id: a.providerId,
      livemode: false,
      amount_total: 1210,
      currency: 'eur',
      metadata: { riskAttempt: 'a' },
      payment_status: 'paid',
      status: 'complete',
      payment_intent: intent,
      ...changes,
    } as unknown as Stripe.Checkout.Session);
  expect(read().status).toBe('SUCCEEDED');
  expect(
    read({
      payment_status: 'unpaid',
      payment_intent: { ...intent, status: 'processing' },
    }).status,
  ).toBe('PENDING');
  for (const change of [
    { livemode: true },
    { amount_total: 1 },
    { metadata: {} },
    { payment_intent: { ...intent, amount_received: 1 } },
    { status: 'open', url: 'https://example.org' },
  ]) {
    expect(() => read(change)).toThrow();
  }
});
