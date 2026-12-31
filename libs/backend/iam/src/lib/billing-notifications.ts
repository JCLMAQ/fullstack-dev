import type { BillingEvent, Subscription } from '@db/prisma';
import type { PrismaClientService } from '@db/prisma-client';

type Connection = Pick<PrismaClientService['db'], 'query' | 'raw' | 'execute'>;
type Alert = {
  source: string;
  message: string;
  permission: string;
  target?: string;
};
const day = 86400000;
export const emailEnabled = () =>
  process.env['BILLING_EMAIL_ENABLED'] === 'true';

// Resolve recipients from current company-wide grants. Local grants never
// expose other sites, contracts, or the company-wide license count.
export async function audience(db: Connection, companyId: string, userId = '') {
  if (!companyId && !userId)
    throw new Error('Destinataire ou entreprise manquant');
  const rows = await db.query(
    db.raw.sql`
 SELECT DISTINCT m.id,c."legalName" AS company,u.email,coalesce(p.code,'') AS permission
 FROM iam."Membership" m
 JOIN organization."Company" c ON c.id=m."companyId" AND c.status='ACTIVE'
 JOIN public."User" u ON u.id=m."userId" AND u."isDeleted"=0 AND u."isDeletedDT" IS NULL AND u."isSuspended" IS NULL
 LEFT JOIN billing."License" l ON l."membershipId"=m.id AND l."revokedAt" IS NULL
 LEFT JOIN iam."RoleAssignment" a ON a."membershipId"=m.id AND a."companyId"=m."companyId"
   AND a.scope='COMPANY' AND a.active AND a."revokedAt" IS NULL
   AND a."validFrom"<=now() AND (a."validUntil" IS NULL OR a."validUntil">now())
   AND (l.category IS NULL OR l.category='PAID')
 LEFT JOIN iam."Role" r ON r.id=a."roleId" AND r.active AND r.level='COMPANY'
 LEFT JOIN iam."RolePermission" rp ON rp."roleId"=r.id AND rp."companyId"=m."companyId"
 LEFT JOIN iam."Permission" p ON p.id=rp."permissionId" AND p.context='COMPANY'
   AND p.code IN ('license.allocate','license.read','license.exempt','subscription.read','invoice.read')
 WHERE m.status='ACTIVE' AND m."validFrom"<=now() AND (m."validUntil" IS NULL OR m."validUntil">now())
 AND (m."companyId"=${companyId} OR ${companyId}::text='')
 AND (m."userId"=${userId} OR ${userId}::text='')
 `
      .returnsRow({
        id: 'pg/text@1',
        company: 'pg/text@1',
        email: 'pg/text@1',
        permission: 'pg/text@1',
      })
      .build(),
  );
  const recipients = new Map<
    string,
    { company: string; email: string; permissions: Set<string> }
  >();
  for (const row of rows) {
    const recipient = recipients.get(row.id) ?? {
      company: row.company,
      email: row.email,
      permissions: new Set(['SELF']),
    };
    if (row.permission) recipient.permissions.add(row.permission);
    recipients.set(row.id, recipient);
  }
  return recipients;
}

export async function notify(
  db: Connection,
  companyId: string,
  alerts: Alert[],
  allowMail = true,
) {
  if (!alerts.length || !companyId) return;
  const records = [];
  for (const [membershipId, person] of await audience(db, companyId)) {
    for (const a of alerts) {
      if (
        a.target
          ? membershipId !== a.target
          : !person.permissions.has(a.permission)
      )
        continue;
      records.push({
        membershipId,
        source: a.source,
        permission: a.permission,
        message: a.message,
      });
    }
  }
  if (!records.length) return;
  // Stable order also prevents competing schedulers locking the same keys in reverse order.
  records.sort(
    (a, b) =>
      a.membershipId.localeCompare(b.membershipId) ||
      a.source.localeCompare(b.source),
  );
  await db.execute(
    db.raw.sql`
 INSERT INTO billing."BillingNotification" (id,"companyId","membershipId",source,permission,message,"sendAfter")
 SELECT gen_random_uuid()::text,${companyId},x."membershipId",x.source,x.permission,x.message,
 CASE WHEN ${allowMail && emailEnabled()}::boolean THEN now() END
 FROM jsonb_to_recordset(${JSON.stringify(records)}::jsonb) AS x("membershipId" text,source text,permission text,message text)
 ON CONFLICT ("membershipId",source) DO NOTHING`
      .affectedCount()
      .build(),
  );
}

export async function notifyEvent(
  db: Connection,
  event: BillingEvent,
  sub: Subscription | null,
  used: number,
  site?: string,
  reserved = 0,
) {
  const { id, action, companyId } = event;
  const data = JSON.parse(event.detail);
  const alerts: Alert[] = [];
  const add = (permission: string, message: string, target?: string) =>
    alerts.push({ source: id + ':' + permission, permission, message, target });
  if (action === 'REQUEST')
    add(
      'license.allocate',
      `${site} demande ${data.seats} place(s) supplémentaire(s).`,
    );
  if (action === 'SCHEDULE' && data.line.seats < Math.max(used, reserved)) {
    add(
      'subscription.read',
      `Réduction à ${data.line.seats} places impossible en l’état. Libérez les places attribuées ou réservées avant l’échéance.`,
    );
  }
  if (action === 'DELEGATE')
    add(
      'SELF',
      'Vous pouvez désormais gérer les licences dans Mes structures.',
      data.membershipId,
    );
  if (action === 'assign' || action === 'convert') {
    add(
      'SELF',
      data.category === 'PAID'
        ? 'Une licence payante vous a été attribuée.'
        : `Votre accès en lecture seule expire le ${dateLabel(new Date(data.expiresAt))}.`,
      data.membershipId,
    );
    if (sub && data.category === 'PAID') {
      if (used + 1 === sub.seats)
        add(
          'license.read',
          `Quota épuisé. Les ${sub.seats} places sont attribuées.`,
        );
      else if (used * 5 < sub.seats * 4 && (used + 1) * 5 >= sub.seats * 4)
        add(
          'license.read',
          `Seuil de 80 % atteint. ${used + 1} places attribuées sur ${sub.seats}.`,
        );
    }
  }
  if (action === 'revoke')
    add('SELF', 'Votre licence a été retirée.', data.membershipId);
  if (action === 'TRIAL')
    add(
      'subscription.read',
      `Essai démarré. Fin prévue le ${dateLabel(new Date(data.line.ends))}.`,
    );
  if (['START', 'INCREASE', 'RENEW'].includes(action))
    add(
      'invoice.read',
      'Une nouvelle facture est disponible dans votre espace de facturation.',
    );
  if (action === 'EXPIRE')
    add('subscription.read', 'Votre abonnement ou période d’essai a expiré.');
  if (action === 'RENEWAL_BLOCKED')
    add(
      'subscription.read',
      'Renouvellement bloqué. Vérifiez le quota, les réservations et le statut de l’entreprise.',
    );
  await notify(db, companyId, alerts);
}

function dateLabel(date: Date) {
  return (
    date.toLocaleString('fr-BE', {
      timeZone: 'Europe/Brussels',
      dateStyle: 'short',
      timeStyle: 'short',
    }) + ' (Bruxelles)'
  );
}

export function reminder(ends: Date, now: Date, thresholds: number[]) {
  const remaining = Math.ceil((+ends - +now) / day);
  if (remaining <= 0) return 0;
  return thresholds.find((n) => remaining <= n);
}

export async function deadlines(db: Connection, now = new Date()) {
  const alerts = new Map<string, Alert[]>();
  function add(company: string, alert: Alert) {
    const list = alerts.get(company) ?? [];
    list.push(alert);
    alerts.set(company, list);
  }
  const clock = now.toISOString();
  const licenses = await db.query(
    db.raw.sql`
 SELECT l."companyId",l."membershipId",l."expiresAt"::text AS ends,l.category,u.email
 FROM billing."License" l JOIN iam."Membership" m ON l."membershipId"=m.id
 JOIN public."User" u ON u.id=m."userId"
 WHERE l."revokedAt" IS NULL AND l.category IN ('GUEST','EXEMPT')
 AND l."expiresAt" BETWEEN ${clock}::timestamptz-interval '1 day' AND ${clock}::timestamptz+interval '7 days'
 `
      .returnsRow({
        companyId: 'pg/text@1',
        membershipId: 'pg/text@1',
        ends: 'pg/text@1',
        category: 'pg/text@1',
        email: 'pg/text@1',
      })
      .build(),
  );
  for (const l of licenses) {
    const ends = new Date(l.ends);
    const threshold = reminder(ends, now, [1, 7]);
    const source = 'license:' + l.membershipId + ':' + +ends + ':' + threshold;
    const label = l.category === 'GUEST' ? 'Accès invité' : 'Exemption';
    const when = (threshold ? 'expire le ' : 'a expiré le ') + dateLabel(ends);
    add(l.companyId, {
      source,
      permission: 'SELF',
      target: l.membershipId,
      message: `Votre accès en lecture seule ${when}.`,
    });
    add(l.companyId, {
      source,
      permission: 'license.exempt',
      message: `${label} de ${l.email} · ${when}.`,
    });
  }
  const overdue = await db.query(
    db.raw.sql`
    SELECT "companyId", ends::text AS ends FROM billing."Subscription" WHERE status='PAST_DUE'
  `
      .returnsRow({ companyId: 'pg/text@1', ends: 'pg/text@1' })
      .build(),
  );
  for (const s of overdue)
    add(s.companyId, {
      source: 'late:' + s.ends,
      permission: 'subscription.read',
      message:
        'Un paiement est en retard. Vérifiez la situation de votre abonnement.',
    });
  const contracts = await db.query(
    db.raw.sql`
 SELECT s."companyId",s.status,p.cycle,
 (CASE WHEN s.status='PAST_DUE' THEN s."graceUntil" ELSE s.ends END)::text AS ends,
 (s."nextSeats" IS NOT NULL)::text AS scheduled
 FROM billing."Subscription" s JOIN billing."Price" p ON p.id=s."priceId"
 WHERE (s.status IN ('ACTIVE','TRIAL') AND s.ends>${clock}::timestamptz AND s.ends<=${clock}::timestamptz+interval '30 days')
 OR (s.status='PAST_DUE' AND NOT s."collectionHold" AND s."graceUntil" BETWEEN ${clock}::timestamptz-interval '1 day' AND ${clock}::timestamptz+interval '7 days')
 `
      .returnsRow({
        companyId: 'pg/text@1',
        status: 'pg/text@1',
        cycle: 'pg/text@1',
        ends: 'pg/text@1',
        scheduled: 'pg/text@1',
      })
      .build(),
  );
  for (const s of contracts) {
    const ends = new Date(s.ends);
    const trial = s.status === 'TRIAL';
    const late = s.status === 'PAST_DUE';
    const threshold = reminder(
      ends,
      now,
      !late && !trial && s.cycle === 'YEAR' ? [7, 30] : [1, 7],
    );
    if (threshold === undefined) continue;
    const label = late
      ? 'Retard de paiement. Fin du délai de grâce'
      : trial
        ? 'Fin de l’essai'
        : s.scheduled === 'true'
          ? 'Renouvellement prévu'
          : 'Fin du contrat sans renouvellement';
    add(s.companyId, {
      source: `contract:${s.status}:${+ends}:${s.scheduled}:${threshold}`,
      permission: 'subscription.read',
      message: `${label} le ${dateLabel(ends)}.`,
    });
  }
  for (const [company, list] of alerts) await notify(db, company, list);
}
