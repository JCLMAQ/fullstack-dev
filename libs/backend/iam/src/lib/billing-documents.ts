import { BadRequestException, ConflictException } from '@nestjs/common';
import type { BillingProfile, Invoice, FiscalDocument } from '@db/prisma';
import type { PrismaClientService } from '@db/prisma-client';
import { notify } from './billing-notifications';

export type Tx = Parameters<
  Parameters<PrismaClientService['db']['transaction']>[0]
>[0];
export interface Party {
  name: string;
  street: string;
  city: string;
  postal: string;
  country: string;
  vat: string;
  email: string;
  scheme: string;
  endpoint: string;
  reference: string;
}
export interface Snapshot {
  seller: Party;
  buyer: Party;
  taxMode: string;
  rateBps: number;
  basis: string;
  line: {
    plan: string;
    quantity: number;
    cycle: string;
    unitCents: number;
    numerator: number;
    denominator: number;
    starts: string;
    ends: string;
  };
  originalDate?: string;
}
export function field(value: unknown, required = true) {
  if (
    typeof value !== 'string' ||
    value.length > 250 ||
    (required && !value.trim()) ||
    /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(value)
  )
    throw new BadRequestException('Champ manquant ou invalide.');
  return value.trim();
}
export function party(input: Party, seller = false): Party {
  if (!input) throw new BadRequestException();
  const country = field(input.country).toUpperCase();
  const vat = field(input.vat).toUpperCase().replace(/[ .-]/g, '');
  const email = field(input.email);
  if (
    !/^[A-Z]{2}$/.test(country) ||
    !/^\S+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^([A-Z]{2})[A-Z0-9]{2,14}$/.test(vat)
  )
    throw new BadRequestException(
      'Vérifiez le pays, la TVA et l’adresse e-mail.',
    );
  if (seller && country !== 'BE')
    throw new BadRequestException('Émetteur belge requis.');
  let scheme = field(input.scheme ?? '', false),
    endpoint = field(input.endpoint ?? '', false);
  if (country === 'BE') {
    if (
      !/^BE[01]\d{9}$/.test(vat) ||
      97 - (Number(vat.slice(2, 10)) % 97) !== Number(vat.slice(-2))
    )
      throw new BadRequestException('Numéro de TVA belge invalide.');
    scheme = '0208';
    endpoint = vat.slice(2);
  } else if (!/^\d{4}$/.test(scheme) || !endpoint)
    throw new BadRequestException('Identifiant Peppol requis.');
  return {
    name: field(input.name),
    street: field(input.street),
    city: field(input.city),
    postal: field(input.postal),
    country,
    vat,
    email,
    scheme,
    endpoint,
    reference: field(input.reference ?? '', !seller),
  };
}

export function tax(netCents: number, rateBps: number) {
  if (
    !Number.isSafeInteger(netCents) ||
    netCents < 0 ||
    !Number.isInteger(rateBps) ||
    rateBps < 0 ||
    rateBps > 10000
  )
    throw new BadRequestException('Montant ou taux invalide.');
  const taxCents = Number(
    (BigInt(netCents) * BigInt(rateBps) + 5000n) / 10000n,
  );
  const grossCents = netCents + taxCents;
  if (grossCents > 2147483647)
    throw new BadRequestException('Montant TVAC trop élevé.');
  return { netCents, taxCents, grossCents };
}
export function taxPreview(profile: BillingProfile | null, net: number) {
  return profile?.approvedAt && profile.rateBps !== null
    ? {
        ...tax(net, profile.rateBps),
        rateBps: profile.rateBps,
        mode: profile.taxMode,
        profileRevision: profile.revision,
      }
    : null;
}
export function businessDate(date: Date) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

async function nextNumber(tx: Tx, credit: boolean, issuedAt: Date) {
  const prefix =
    (credit ? 'NC' : 'FAC') + '-' + businessDate(issuedAt).slice(0, 4);
  const [row] = await tx.query(
    tx.raw.sql`
 INSERT INTO billing."DocumentSeries" (id,counter) VALUES (${prefix},1)
 ON CONFLICT (id) DO UPDATE SET counter=billing."DocumentSeries".counter+1
 RETURNING counter`
      .returnsRow({ counter: 'pg/int4@1' })
      .build(),
  );
  return prefix + '-' + String(row.counter).padStart(6, '0');
}

// All callers hold the company lock until the document and its event commit.
export async function issue(tx: Tx, invoice: Invoice, eventId: string) {
  const { companyId } = invoice;
  const b = tx.orm.billing;
  const profile = await b.BillingProfile.where({ companyId }).first();
  const issuer = await b.BillingIssuer.where({ id: 'platform' }).first();
  if (
    !issuer ||
    !profile?.approvedAt ||
    profile.rateBps === null ||
    !profile.taxMode
  )
    return null;
  const issuedAt = new Date();
  const dueAt = new Date(businessDate(issuedAt) + 'T12:00:00Z');
  dueAt.setUTCDate(dueAt.getUTCDate() + issuer.paymentDays);
  const snapshot: Snapshot = {
    seller: JSON.parse(issuer.seller),
    buyer: JSON.parse(profile.buyer),
    taxMode: profile.taxMode,
    rateBps: profile.rateBps,
    basis: profile.basis ?? '',
    line: JSON.parse(invoice.line),
  };
  return b.FiscalDocument.create({
    companyId,
    invoiceId: invoice.id,
    eventId,
    issuedAt,
    dueAt,
    number: await nextNumber(tx, false, issuedAt),
    snapshot: JSON.stringify(snapshot),
    ...tax(invoice.totalCents, profile.rateBps),
  });
}

export async function adjust(
  tx: Tx,
  companyId: string,
  actorId: string,
  action: string,
  body: {
    invoiceId: string;
    requestId: string;
    reason: string;
    netCents: number;
    expectedBalance: number;
    revision: number;
    issuerRevision: number;
  },
) {
  const { invoiceId, requestId } = body;
  const b = tx.orm.billing;
  const invoice = await b.Invoice.where({ companyId, id: invoiceId }).first();
  if (!invoice) throw new BadRequestException();
  const isCredit = action === 'credit';
  const reason = isCredit ? field(body.reason) : null;
  const detail = JSON.stringify({
    invoiceId,
    reason,
    expectedBalance: body.expectedBalance,
    amount: isCredit ? body.netCents : null,
    revision: body.revision,
    issuerRevision: body.issuerRevision,
  });
  const previous = await b.BillingEvent.where({ companyId, requestId }).first();
  if (previous) {
    if (
      previous.actorId !== actorId ||
      previous.action !== action ||
      previous.detail !== detail
    )
      throw new ConflictException();
    return b.FiscalDocument.where({ eventId: previous.id }).first();
  }
  if (
    isCredit &&
    (await b.PaymentAttempt.where({
      companyId,
      invoiceId,
      status: 'PENDING',
    }).first())
  )
    throw new ConflictException(
      'Attendez la fin du paiement avant de créditer cette facture.',
    );
  const event = await b.BillingEvent.create({
    companyId,
    requestId,
    actorId,
    action,
    detail,
  });
  const docs = await b.FiscalDocument.where({ companyId, invoiceId }).all();
  const original = docs.find((d) => !d.originalNumber);
  let doc: FiscalDocument | null;
  if (!isCredit) {
    if (original) throw new ConflictException('Pièce déjà émise.');
    await tx.query(
      tx.raw
        .sql`SELECT id FROM billing."BillingIssuer" WHERE id='platform' FOR SHARE`
        .returnsRow({ id: 'pg/text@1' })
        .build(),
    );
    const profile = await b.BillingProfile.where({ companyId }).first();
    const issuer = await b.BillingIssuer.where({ id: 'platform' }).first();
    if (
      !issuer ||
      !profile ||
      profile.revision !== body.revision ||
      issuer.revision !== body.issuerRevision
    )
      throw new ConflictException('Actualisez les données fiscales.');
    doc = await issue(tx, invoice, event.id);
    if (!doc)
      throw new ConflictException(
        'Validez les coordonnées et le régime fiscal.',
      );
  } else {
    if (!original) throw new ConflictException('Facture non émise.');
    const credits = docs.filter((d) => d.originalNumber);
    const remaining =
      original.netCents - credits.reduce((sum, c) => sum + c.netCents, 0);
    const vatLeft =
      original.taxCents - credits.reduce((sum, c) => sum + c.taxCents, 0);
    if (body.expectedBalance !== remaining)
      throw new ConflictException(
        'Le solde a changé. Actualisez la facture avant de la créditer.',
      );
    const amount = body.netCents;
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > remaining)
      throw new ConflictException('Montant supérieur au solde ou invalide.');
    const snapshot: Snapshot = JSON.parse(original.snapshot);
    const totals = tax(amount, snapshot.rateBps);
    if (
      totals.taxCents + tax(remaining - amount, snapshot.rateBps).taxCents !==
      vatLeft
    )
      throw new ConflictException(
        'Écart d’arrondi de TVA. Ajustez le montant ou créditez le solde.',
      );
    const issuedAt = new Date();
    doc = await b.FiscalDocument.create({
      companyId,
      invoiceId,
      eventId: event.id,
      issuedAt,
      number: await nextNumber(tx, true, issuedAt),
      originalNumber: original.number,
      reason,
      ...totals,
      snapshot: JSON.stringify({
        ...snapshot,
        originalDate: businessDate(original.issuedAt),
      }),
    });
  }
  await notify(tx, companyId, [
    {
      source: event.id,
      permission: 'invoice.read',
      message:
        (isCredit ? 'Note de crédit ' : 'Facture ') +
        doc.number +
        ' disponible.',
    },
  ]);
  return doc;
}
