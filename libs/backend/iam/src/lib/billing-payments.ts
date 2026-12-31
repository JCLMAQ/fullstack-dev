import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import type { FiscalDocument, PaymentAttempt } from '@db/prisma';
import type { PrismaClientService } from '@db/prisma-client';
import type { Tx } from './billing-documents';
import { notify } from './billing-notifications';
import { paymentMode, stripeResult, type Result } from './stripe-sandbox';

type Db = PrismaClientService['db'];
export interface PaymentRequest {
  requestId: string;
  expectedCents: number;
  scenario?: 'SUCCESS' | 'DECLINE';
  amountCents?: number;
}
export function balance(docs: FiscalDocument[], payments: PaymentAttempt[]) {
  const gross = docs.reduce(
    (sum, d) => sum + (d.originalNumber ? -d.grossCents : d.grossCents),
    0,
  );
  const paid = payments.reduce(
    (sum, p) =>
      sum +
      (p.status === 'SUCCEEDED'
        ? p.kind === 'PAY'
          ? p.amountCents
          : -p.amountCents
        : 0),
    0,
  );
  return {
    gross,
    paid,
    due: Math.max(0, gross - paid),
    refundable: Math.max(0, paid - gross),
  };
}
export async function lockCompany(tx: Tx, companyId: string) {
  const rows = await tx.query(
    tx.raw
      .sql`SELECT id FROM organization."Company" WHERE id=${companyId} FOR UPDATE`
      .returnsRow({ id: 'pg/text@1' })
      .build(),
  );
  if (!rows.length) throw new NotFoundException();
}

// Only subscriptions explicitly enrolled in sandbox collections are affected.
// The first overdue unpaid invoice anchors the grace period, even after retries.
export async function reconcileDebt(tx: Tx, companyId: string) {
  const b = tx.orm.billing;
  const sub = await b.Subscription.where({ companyId }).first();
  if (
    !sub ||
    paymentMode() === 'OFF' ||
    (!sub.collectionHold && (sub.status !== 'ACTIVE' || sub.graceDays === null))
  )
    return;
  if (!['ACTIVE', 'PAST_DUE', 'SUSPENDED'].includes(sub.status)) return;
  const [late] =
    sub.graceDays === null
      ? []
      : await tx.query(
          tx.raw.sql`
 WITH outstanding AS (
 SELECT d."invoiceId",max(d."dueAt") AS due,
 sum(CASE WHEN d."originalNumber" IS NULL THEN d."grossCents" ELSE -d."grossCents" END) AS gross
 FROM billing."FiscalDocument" d WHERE d."companyId"=${companyId} GROUP BY d."invoiceId"
 ), paid AS (
 SELECT "invoiceId",sum(CASE WHEN kind='PAY' THEN "amountCents" ELSE -"amountCents" END) AS received
 FROM billing."PaymentAttempt" WHERE "companyId"=${companyId} AND status='SUCCEEDED' GROUP BY "invoiceId"
 )
 SELECT (((due AT TIME ZONE 'Europe/Brussels')::date + 1 + ${sub.graceDays}::int)::timestamp AT TIME ZONE 'Europe/Brussels')::text AS deadline
 FROM outstanding LEFT JOIN paid USING ("invoiceId")
 WHERE gross>coalesce(received,0) AND (due AT TIME ZONE 'Europe/Brussels')::date < (now() AT TIME ZONE 'Europe/Brussels')::date
 ORDER BY due LIMIT 1`
            .returnsRow({ deadline: 'pg/text@1' })
            .build(),
        );
  const graceUntil = late ? new Date(late.deadline) : null;
  const status = graceUntil
    ? +graceUntil <= Date.now()
      ? 'SUSPENDED'
      : 'PAST_DUE'
    : 'ACTIVE';
  if (
    sub.status === status &&
    sub.graceUntil?.getTime() === graceUntil?.getTime()
  )
    return;
  const revision = sub.revision + 1;
  await b.Subscription.where({ companyId }).updateAndCount({
    status,
    graceUntil,
    collectionHold: !!late,
    revision,
  });
  const action =
    status === 'ACTIVE'
      ? 'PAYMENT_RESTORED'
      : status === 'SUSPENDED'
        ? 'PAYMENT_HOLD'
        : 'PAYMENT_LATE';
  const event = await b.BillingEvent.create({
    companyId,
    actorId: 'system',
    requestId: 'debt:' + revision,
    action,
    detail: JSON.stringify({ graceUntil }),
  });
  const message =
    status === 'ACTIVE'
      ? 'Restriction pour impayé levée.'
      : status === 'SUSPENDED'
        ? 'Accès métier suspendu pour impayé.'
        : 'Une facture est en retard. Consultez le délai de grâce.';
  await notify(
    tx,
    companyId,
    [
      {
        permission: 'subscription.read',
        message: 'Test · ' + message,
        source: event.id,
      },
    ],
    false,
  );
}

async function settle(
  tx: Tx,
  a: PaymentAttempt,
  result: Result,
  webhookId?: string,
) {
  const { companyId, id } = a;
  const b = tx.orm.billing;
  const current = await b.PaymentAttempt.where({ id, companyId }).first();
  if (!current || current.status !== 'PENDING') return current?.status;
  if (current.providerId && current.providerId !== result.providerId)
    throw new ConflictException();
  if (webhookId) {
    const key = { companyId, requestId: 'stripe:' + webhookId };
    if (await b.BillingEvent.where(key).first()) return current.status;
    await b.BillingEvent.create({
      ...key,
      actorId: 'stripe-test',
      action: 'STRIPE_EVENT',
      detail: JSON.stringify({ id }),
    });
  }
  const { status, providerId } = result;
  await b.PaymentAttempt.where({ id }).updateAndCount({
    status,
    providerId,
    intentId: result.intentId ?? a.intentId,
  });
  if (status === 'PENDING' && !result.declined) return status;
  const action =
    result.declined && status === 'PENDING'
      ? 'PAY_DECLINED'
      : a.kind + '_' + status;
  const requestId = 'payment:' + id + ':' + action;
  if (await b.BillingEvent.where({ companyId, requestId }).first())
    return status;
  const event = await b.BillingEvent.create({
    companyId,
    requestId,
    actorId: 'system',
    action,
    detail: JSON.stringify({
      id,
      invoiceId: a.invoiceId,
      amountCents: a.amountCents,
    }),
  });
  const label = a.kind === 'PAY' ? 'Paiement' : 'Remboursement';
  const outcome =
    status === 'SUCCEEDED'
      ? 'confirmé'
      : status === 'EXPIRED'
        ? 'expiré'
        : 'refusé';
  await notify(
    tx,
    companyId,
    [
      {
        source: event.id,
        permission: 'invoice.read',
        message: `Test · ${label} ${outcome} · ${(a.amountCents / 100).toFixed(2)} EUR.`,
      },
    ],
    false,
  );
  await reconcileDebt(tx, companyId);
  return status;
}

// Remote operations use a durable local reservation and the same provider
// idempotency key on retry. Do not hold a database lock during an HTTP call.
export async function syncAttempt(
  db: Db,
  a: PaymentAttempt,
  webhookId?: string,
) {
  if (a.status !== 'PENDING' || a.provider !== 'STRIPE_TEST')
    return { status: a.status };
  let result: Result;
  try {
    result = await stripeResult(a);
  } catch {
    Logger.warn('Vérification Stripe test en attente pour ' + a.id, 'Paiement');
    throw new ServiceUnavailableException(
      'Résultat Stripe à vérifier. La tentative est conservée.',
    );
  }
  return db.transaction(async (tx) => {
    await lockCompany(tx, a.companyId);
    const status = await settle(tx, a, result, webhookId);
    return { status, url: status === 'PENDING' ? result.url : undefined };
  });
}

export async function payment(
  db: Db,
  companyId: string,
  invoiceId: string,
  actorId: string,
  kind: 'PAY' | 'REFUND',
  body: PaymentRequest,
) {
  const provider = paymentMode();
  if (provider === 'OFF')
    throw new ServiceUnavailableException('Paiements de test désactivés.');
  const local = provider === 'LOCAL';
  if (
    !body ||
    !Number.isSafeInteger(body.expectedCents) ||
    body.expectedCents <= 0 ||
    (local
      ? !['SUCCESS', 'DECLINE'].includes(body.scenario ?? '')
      : body.scenario !== undefined)
  )
    throw new BadRequestException();
  const { requestId } = body;
  const detail = JSON.stringify({
    invoiceId,
    kind,
    provider,
    expectedCents: body.expectedCents,
    amount: body.amountCents,
    scenario: body.scenario,
  });
  const attempt = await db.transaction(async (tx) => {
    await lockCompany(tx, companyId);
    const b = tx.orm.billing;
    const previous = await b.BillingEvent.where({
      companyId,
      requestId,
    }).first();
    if (previous) {
      if (
        previous.detail !== detail ||
        previous.actorId !== actorId ||
        previous.action !== kind
      )
        throw new ConflictException();
      const existing = await b.PaymentAttempt.where({
        companyId,
        eventId: previous.id,
      }).first();
      if (!existing) throw new ConflictException();
      return existing;
    }
    const docs = await b.FiscalDocument.where({ companyId, invoiceId }).all();
    if (!docs.some((d) => !d.originalNumber)) throw new NotFoundException();
    const attempts = await b.PaymentAttempt.where({
      companyId,
      invoiceId,
    }).all();
    if (
      attempts.some(
        (a) =>
          a.status === 'PENDING' ||
          (a.status === 'SUCCEEDED' && a.provider !== provider),
      )
    )
      throw new ConflictException(
        'Opération en cours ou environnement différent.',
      );
    const { due, refundable } = balance(docs, attempts);
    const limit = kind === 'PAY' ? due : refundable;
    if (!limit || limit !== body.expectedCents)
      throw new ConflictException('Solde modifié. Actualisez la facture.');
    const amountCents = kind === 'PAY' ? due : body.amountCents;
    if (
      typeof amountCents !== 'number' ||
      !Number.isSafeInteger(amountCents) ||
      amountCents <= 0 ||
      amountCents > limit
    )
      throw new BadRequestException('Montant de remboursement invalide.');
    if (
      !local &&
      kind === 'PAY' &&
      (amountCents < 50 || amountCents > 99999999)
    )
      throw new BadRequestException('Montant incompatible avec Checkout.');
    const charge = attempts.find(
      (a) => a.kind === 'PAY' && a.status === 'SUCCEEDED',
    );
    if (kind === 'REFUND' && !charge?.intentId) throw new ConflictException();
    const event = await b.BillingEvent.create({
      companyId,
      requestId,
      actorId,
      action: kind,
      detail,
    });
    const a = await b.PaymentAttempt.create({
      companyId,
      invoiceId,
      provider,
      kind,
      amountCents,
      status: 'PENDING',
      eventId: event.id,
      intentId: charge?.intentId ?? null,
    });
    if (!local) return a;
    const status = body.scenario === 'SUCCESS' ? 'SUCCEEDED' : 'FAILED';
    await settle(tx, a, {
      providerId: 'sim_' + a.id,
      status,
      intentId: a.intentId ?? 'sim_pi_' + a.id,
    });
    return { ...a, status };
  });
  return syncAttempt(db, attempt);
}

export async function paymentSummary(db: Db, companyId?: string) {
  const b = db.orm.billing;
  const filter = companyId ? { companyId } : {};
  const attempts = await b.PaymentAttempt.where(filter)
    .orderBy((p) => p.createdAt.desc())
    .all();
  const terms = await b.Subscription.where(filter)
    .select('companyId', 'graceDays', 'collectionHold', 'graceUntil', 'status')
    .all();
  return {
    mode: paymentMode(),
    terms,
    attempts: attempts.map(
      ({ id, invoiceId, provider, amountCents, status, kind, createdAt }) => ({
        id,
        invoiceId,
        provider,
        amountCents,
        status,
        kind,
        createdAt,
      }),
    ),
  };
}
