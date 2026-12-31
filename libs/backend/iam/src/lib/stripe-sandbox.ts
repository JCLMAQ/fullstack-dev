import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { PaymentAttempt } from '@db/prisma';
import Stripe from 'stripe';

export type Result = {
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED';
  providerId: string;
  intentId?: string;
  url?: string;
  declined?: boolean;
};

export function paymentMode() {
  if (!['development', 'test'].includes(process.env['NODE_ENV'] ?? ''))
    return 'OFF';
  const mode = process.env['BILLING_PAYMENT_MODE'] ?? 'LOCAL';
  if (mode === 'LOCAL') return mode;
  return mode === 'STRIPE_TEST' &&
    process.env['STRIPE_TEST_SECRET_KEY']?.startsWith('sk_test_')
    ? 'STRIPE_TEST'
    : 'OFF';
}

function client() {
  const key = process.env['STRIPE_TEST_SECRET_KEY'];
  if (paymentMode() !== 'STRIPE_TEST' || !key?.startsWith('sk_test_'))
    throw new ServiceUnavailableException('Stripe test non configuré.');
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 1 });
}

export function verifyEvent(raw: Buffer, signature: string) {
  const secret = process.env['STRIPE_TEST_WEBHOOK_SECRET'];
  if (!secret?.startsWith('whsec_') || !signature || !raw)
    throw new BadRequestException();
  const sdk = client();
  try {
    const event = sdk.webhooks.constructEvent(raw, signature, secret);
    if (event.livemode) throw new Error();
    const obj = event.data.object as { metadata?: Record<string, string> };
    return {
      id: event.id,
      type: event.type,
      attemptId: obj.metadata?.['riskAttempt'],
    };
  } catch {
    throw new BadRequestException('Notification Stripe test invalide.');
  }
}

export function checkoutResult(
  a: PaymentAttempt,
  s: Stripe.Checkout.Session,
): Result {
  if (
    s.livemode !== false ||
    s.currency !== 'eur' ||
    s.amount_total !== a.amountCents ||
    s.metadata?.['riskAttempt'] !== a.id ||
    !s.id.startsWith('cs_test_') ||
    (a.providerId && a.providerId !== s.id)
  )
    throw new Error('Session non concordante');
  const intent = typeof s.payment_intent === 'object' ? s.payment_intent : null;
  const paid = s.payment_status === 'paid';
  if (
    paid &&
    (!intent ||
      intent.livemode !== false ||
      intent.amount_received !== a.amountCents ||
      intent.currency !== 'eur' ||
      intent.status !== 'succeeded')
  )
    throw new Error('Encaissement non confirmé');
  const declined =
    intent?.status === 'requires_payment_method' && !!intent.last_payment_error;
  const status = paid
    ? 'SUCCEEDED'
    : s.status === 'expired'
      ? 'EXPIRED'
      : s.status === 'complete' && (declined || intent?.status === 'canceled')
        ? 'FAILED'
        : 'PENDING';
  const url = s.status === 'open' && s.url ? new URL(s.url) : null;
  if (url && url.origin !== 'https://checkout.stripe.com')
    throw new Error('Origine Checkout invalide');
  return {
    status,
    providerId: s.id,
    intentId: intent?.id,
    url: url?.href,
    declined,
  };
}

export async function stripeResult(a: PaymentAttempt): Promise<Result> {
  try {
    return await requestResult(a);
  } catch (error) {
    if (
      !a.providerId &&
      error instanceof Stripe.errors.StripeInvalidRequestError &&
      error.statusCode === 400
    ) {
      return { providerId: 'rejected_' + a.id, status: 'FAILED' };
    }
    throw error;
  }
}
async function requestResult(a: PaymentAttempt): Promise<Result> {
  const sdk = client();
  const options = { idempotencyKey: 'risk-mgt-' + a.id };
  const metadata = { riskAttempt: a.id };
  // Never replay an ambiguous creation beyond the provider's idempotency window.
  if (!a.providerId && Date.now() - a.createdAt.getTime() > 23 * 3600000)
    throw new Error('Rapprochement manuel requis');
  if (a.kind === 'REFUND') {
    if (!a.intentId) throw new Error('Paiement absent');
    const refund = a.providerId
      ? await sdk.refunds.retrieve(a.providerId)
      : await sdk.refunds.create(
          { amount: a.amountCents, payment_intent: a.intentId, metadata },
          options,
        );
    if (
      refund.currency !== 'eur' ||
      refund.amount !== a.amountCents ||
      refund.payment_intent !== a.intentId ||
      refund.metadata?.['riskAttempt'] !== a.id ||
      (a.providerId && a.providerId !== refund.id)
    )
      throw new Error('Remboursement non concordant');
    return {
      providerId: refund.id,
      status:
        refund.status === 'succeeded'
          ? 'SUCCEEDED'
          : ['failed', 'canceled'].includes(refund.status ?? '')
            ? 'FAILED'
            : 'PENDING',
    };
  }
  const expand = ['payment_intent'];
  if (a.providerId)
    return checkoutResult(
      a,
      await sdk.checkout.sessions.retrieve(a.providerId, { expand }),
    );
  const origin = new URL(
    process.env['API_FRONTEND_URL'] ?? 'http://localhost:4100',
  );
  if (
    origin.protocol !== 'https:' &&
    !(
      origin.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(origin.hostname)
    )
  )
    throw new Error('URL de retour invalide');
  const back =
    origin.origin +
    '/company/' +
    encodeURIComponent(a.companyId) +
    '/billing/overview';
  const session = await sdk.checkout.sessions.create(
    {
      mode: 'payment',
      metadata,
      payment_intent_data: { metadata },
      allowed_payment_method_types: ['card', 'sepa_debit'],
      success_url: back,
      cancel_url: back,
      expand,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: a.amountCents,
            product_data: { name: 'Risk-Mgt · Paiement de test' },
          },
        },
      ],
    },
    options,
  );
  return checkoutResult(a, session);
}
