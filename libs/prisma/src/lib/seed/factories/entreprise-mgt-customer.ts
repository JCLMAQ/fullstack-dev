import { hash } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import type { SeedNamespaces } from '../seed-orm';
import { platformPermissions } from './entreprise-mgt-catalog';

const day = 86_400_000;
const businessDate = (date: Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Brussels' }).format(
    date,
  );

function party(name: string, index: number) {
  const base = 10000000 + index;
  const endpoint = String(base) + String(97 - (base % 97)).padStart(2, '0');
  return {
    name,
    street: `Rue des Ateliers ${index + 1}`,
    postal: '4000',
    city: 'Liège',
    country: 'BE',
    vat: 'BE' + endpoint,
    scheme: '0208',
    endpoint,
    reference: 'DEMO-' + index,
    email: `factures-${index}@example.test`,
  };
}

const seller = party('Plateforme Démo SRL', 0);
const paymentDays = 30;

export async function createDemoAdmin(orm: SeedNamespaces, validFrom: Date) {
  const { platform, iam, billing } = orm;
  const pwdHash = await hash('DemoAdmin!2026', 10);
  const admin = await orm.public.User.create({
    email: 'admin@example.test',
    firstName: 'Alex',
    lastName: 'Martin',
    createdAt: validFrom,
    isValidated: validFrom,
    Roles: ['USER'],
    userSecret: (secret) => secret.create({ pwdHash, isAdmin: false }),
  });
  // Keep the catalogue roles and the support operator's permissions unchanged.
  const role = await platform.PlatformRole.create({
    code: 'DEMO_ADMIN',
    name: 'Administration de démonstration',
  });
  const permissions = await iam.Permission.where({ context: 'PLATFORM' }).all();
  await platform.PlatformRolePermission.createAndCount(
    platformPermissions.map((code) => {
      const permission = permissions.find((p) => p.code === code);
      if (!permission)
        throw new Error('Permission plateforme absente : ' + code);
      return { roleId: role.id, permissionId: permission.id };
    }),
  );
  await platform.PlatformRoleAssignment.create({
    userId: admin.id,
    roleId: role.id,
    validFrom,
  });
  await billing.BillingIssuer.create({
    id: 'platform',
    seller: JSON.stringify(seller),
    paymentDays,
    updatedBy: admin.id,
  });
  return admin.id;
}

interface Customer {
  org: { id: string; name: string };
  index: number;
  actorId: string;
  adminId: string;
  structureId: string;
  starts: Date;
}

export async function createCustomer(orm: SeedNamespaces, customer: Customer) {
  const { org, index, actorId, adminId, structureId, starts } = customer;
  const { platform, billing, iam } = orm;
  const companyId = org.id;
  const buyer = party(org.name + ' SRL', index + 1);
  const trial = index === 2;
  const paid = index === 0;
  const contact = await platform.CustomerContact.create({
    companyId,
    name: ['Léa Renard', 'Paul Denis', 'Nora Lambert'][index],
    position: 'Responsable des achats',
    email: buyer.email,
  });
  const link = { companyId, contactId: contact.id, actorId };
  await platform.CustomerInteraction.createAndCount([
    {
      ...link,
      createdAt: starts,
      stage: 'QUALIFIED',
      channel: 'CALL',
      summary: 'Besoins confirmés pour les sites de Liège et Namur.',
    },
    {
      ...link,
      stage: trial ? 'OFFER' : 'CUSTOMER',
      channel: 'EMAIL',
      summary: trial
        ? 'Offre envoyée pour la fin de la période d’essai.'
        : paid
          ? 'Paiement reçu. Formation des responsables à organiser.'
          : 'Paiement refusé. Relancer le service comptable.',
      followUp: businessDate(new Date(+starts + (paid ? 8 : 3) * day)),
    },
  ]);

  const taxTerms = { taxMode: 'S', rateBps: 2100, basis: '' };
  await billing.BillingProfile.create({
    companyId,
    buyer: JSON.stringify(buyer),
    ...taxTerms,
    approvedBy: actorId,
    approvedAt: starts,
  });
  const plan = ['PROFESSIONAL', 'ESSENTIAL', 'ENTERPRISE'][index];
  const cycle = paid ? 'YEAR' : 'MONTH';
  const price = await billing.Price.where({ plan, cycle })
    .orderBy((p) => p.publishedAt.desc())
    .firstOrThrow();
  const members = await iam.Membership.where({ companyId }).all();
  const admin = members.find((m) => m.userId === adminId);
  if (!admin) throw new Error('Administrateur client absent');
  const seats = members.length + 3;
  const ends = new Date(+starts + 14 * day);
  if (!trial) {
    ends.setTime(+starts);
    ends.setUTCMonth(starts.getUTCMonth() + (paid ? 12 : 1), 1);
    const last = new Date(ends);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    ends.setUTCDate(Math.min(starts.getUTCDate(), last.getUTCDate()));
  }
  const terms = { priceId: price.id, seats, starts, ends };
  await billing.Subscription.create({
    companyId,
    ...terms,
    status: trial ? 'TRIAL' : 'ACTIVE',
    guestLimit: 2,
    exemptLimit: 1,
    maxFreeDays: 14,
  });
  await billing.SeatQuota.create({ companyId, structureId, seats: 2 });
  await billing.License.createAndCount(
    members.map((m) => ({ companyId, membershipId: m.id, assignedAt: starts })),
  );
  const action = trial ? 'TRIAL' : 'START';
  const totalCents = trial ? 0 : price.cents * seats;
  const line = {
    ...terms,
    action,
    plan,
    cycle,
    currency: price.currency,
    quantity: seats,
    unitCents: price.cents,
    numerator: 1,
    denominator: 1,
    totalCents,
    legalName: buyer.name,
    status: 'ACTIVE',
  };
  const event = await billing.BillingEvent.create({
    companyId,
    actorId: adminId,
    requestId: randomUUID(),
    action,
    createdAt: starts,
    detail: JSON.stringify({ line }),
  });
  await billing.BillingNotification.create({
    companyId,
    membershipId: admin.id,
    permission: 'subscription.read',
    source: event.id,
    message: trial
      ? 'Votre essai de 14 jours a commencé.'
      : 'Abonnement activé : ' + price.name,
    createdAt: starts,
    readAt: trial ? null : new Date(),
  });
  if (trial) return;

  const invoice = await billing.Invoice.create({
    companyId,
    eventId: event.id,
    issuedAt: starts,
    line: JSON.stringify(line),
    totalCents,
  });
  const prefix = 'FAC-' + businessDate(starts).slice(0, 4);
  const counter = index + 1;
  if (counter === 1)
    await billing.DocumentSeries.create({ id: prefix, counter });
  else
    await billing.DocumentSeries.where({ id: prefix }).updateAndCount({
      counter,
    });
  const number = prefix + '-' + String(counter).padStart(6, '0');
  const taxCents = Math.round((totalCents * taxTerms.rateBps) / 10000);
  const grossCents = totalCents + taxCents;
  const dueAt = new Date(businessDate(starts) + 'T12:00:00Z');
  dueAt.setUTCDate(dueAt.getUTCDate() + paymentDays);
  await billing.FiscalDocument.create({
    companyId,
    invoiceId: invoice.id,
    eventId: event.id,
    number,
    issuedAt: starts,
    dueAt,
    snapshot: JSON.stringify({ seller, buyer, ...taxTerms, line }),
    netCents: totalCents,
    taxCents,
    grossCents,
  });
  const operation = { invoiceId: invoice.id, kind: 'PAY', provider: 'LOCAL' };
  const payment = await billing.BillingEvent.create({
    companyId,
    actorId: adminId,
    requestId: randomUUID(),
    action: 'PAY',
    detail: JSON.stringify({
      ...operation,
      expectedCents: grossCents,
      scenario: paid ? 'SUCCESS' : 'DECLINE',
    }),
  });
  const id = randomUUID();
  await billing.PaymentAttempt.create({
    id,
    companyId,
    ...operation,
    eventId: payment.id,
    amountCents: grossCents,
    status: paid ? 'SUCCEEDED' : 'FAILED',
    providerId: 'sim_' + id,
    intentId: 'sim_pi_' + id,
  });
  await billing.BillingNotification.create({
    companyId,
    membershipId: admin.id,
    permission: 'invoice.read',
    source: payment.id,
    message:
      number +
      (paid ? ' : paiement reçu.' : ' : paiement refusé, veuillez réessayer.'),
  });
}
