import {
  lockCompany,
  payment,
  paymentSummary,
  reconcileDebt,
  syncAttempt,
  type PaymentRequest,
} from './billing-payments';
import { paymentMode } from './stripe-sandbox';
import { NotFoundException } from '@nestjs/common';
import {
  adjust,
  field,
  issue,
  party,
  taxPreview,
  type Party,
} from './billing-documents';
import { ubl } from './billing-ubl';
import { notifyEvent } from './billing-notifications';
import { ActiveUser, ActiveUserData } from '@be/common';
import { PrismaClientService } from '@db/prisma-client';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Logger,
  Param,
  Post,
} from '@nestjs/common';
import { CompanyAccess } from './authorization/company-access';
import { currentPrices, quote } from './billing';

import { allocation, activeAt, currentLicense } from './seat-allocation';
type Order = {
  category?: string;
  reason?: string;
  days?: number;
  targetId?: string;
  assignmentId?: string;
  subtree?: boolean;
  distribute?: boolean;
  priceId: string;
  seats: number;
  trial?: boolean;
  requestId: string;
  preview: string;
};
function requirePermission(user: ActiveUserData, permission: string) {
  if (!user.companyAccess?.permissions.includes(permission)) {
    Logger.warn(
      {
        actor: user.sub,
        company: user.companyAccess?.companyId,
        denied: permission,
      },
      'Billing',
    );
    throw new ForbiddenException();
  }
}
function checkKey(key: string) {
  if (typeof key !== 'string' || !/^[a-zA-Z0-9-]{10,80}$/.test(key))
    throw new BadRequestException();
}

@Controller()
export class BillingController {
  constructor(private readonly prisma: PrismaClientService) {}

  private async platformPermissions(user: ActiveUserData) {
    const db = this.prisma.db;
    const rows = await db.query(
      db.raw.sql`
      SELECT p.code FROM platform."PlatformRoleAssignment" a
      JOIN platform."PlatformRole" r ON r.id=a."roleId" AND r.active
      JOIN platform."PlatformRolePermission" rp ON rp."roleId"=r.id
      JOIN iam."Permission" p ON p.id=rp."permissionId" AND p.context='PLATFORM'
      WHERE a."userId"=${user.sub} AND a.active AND a."revokedAt" IS NULL
      AND a."validFrom"<=now() AND (a."validUntil" IS NULL OR a."validUntil">now())
      AND p.code LIKE 'billing.%'`
        .returnsRow({ code: 'pg/text@1' })
        .build(),
    );
    return rows.map((row) => row.code);
  }

  private async platform(user: ActiveUserData, permission: string) {
    if (!(await this.platformPermissions(user)).includes(permission))
      throw new ForbiddenException();
  }

  @Get('billing/catalog')
  async catalog(@ActiveUser() user: ActiveUserData) {
    const prices = currentPrices(
      await this.prisma.db.orm.billing.Price.all(),
      new Date(),
    );
    return {
      permissions: await this.platformPermissions(user),
      prices: prices.map(({ name, plan, cycle, cents, features, id }) => ({
        name,
        plan,
        cycle,
        cents,
        features,
        id,
      })),
    };
  }

  @Get('platform/billing/:section')
  async platformView(
    @ActiveUser() user: ActiveUserData,
    @Param('section') section: string,
  ) {
    const { billing } = this.prisma.db.orm;
    switch (section) {
      case 'plans':
        await this.platform(user, 'billing.catalog.read');
        return billing.Price.all();
      case 'subscriptions':
        await this.platform(user, 'billing.subscription.manage');
        return this.prisma.db.query(
          this.prisma.db.raw.sql`
        SELECT c."legalName",s."companyId",s.status,s.seats,s."guestLimit",s."exemptLimit",s."maxFreeDays",s.ends::text AS ends,
        p.name, count(l."membershipId")::int AS used
        FROM billing."Subscription" s JOIN organization."Company" c ON c.id=s."companyId"
        JOIN billing."Price" p ON p.id=s."priceId"
        LEFT JOIN billing."License" l ON l."companyId"=s."companyId"
          AND l.category='PAID' AND l."revokedAt" IS NULL
        GROUP BY s."companyId", c."legalName",p.name ORDER BY s.ends
      `
            .returnsRow({
              legalName: 'pg/text@1',
              companyId: 'pg/text@1',
              status: 'pg/text@1',
              seats: 'pg/int4@1',
              guestLimit: 'pg/int4@1',
              exemptLimit: 'pg/int4@1',
              maxFreeDays: 'pg/int4@1',
              ends: 'pg/text@1',
              name: 'pg/text@1',
              used: 'pg/int4@1',
            })
            .build(),
        );
      case 'invoices':
        await this.platform(user, 'billing.invoice.read');
        return {
          payments: await paymentSummary(this.prisma.db),
          invoices: await billing.Invoice.all(),
          documents: await billing.FiscalDocument.all(),
          issuer: await billing.BillingIssuer.where({ id: 'platform' }).first(),
          profiles: await billing.BillingProfile.all(),
        };
      default:
        throw new BadRequestException();
    }
  }

  @Post('companies/:companyId/billing/profile')
  @CompanyAccess({ permissions: ['invoice.profile', 'invoice.read'] })
  async saveBuyer(
    @ActiveUser() user: ActiveUserData,
    @Body() body: { party: Party; revision: number; requestId: string },
  ) {
    const { companyId } = user.companyAccess!;
    checkKey(body?.requestId);
    const buyer = JSON.stringify(party(body.party));
    return this.prisma.db.transaction(async (tx) => {
      await lockCompany(tx, companyId);
      const b = tx.orm.billing;
      const current = await b.BillingProfile.where({ companyId }).first();
      if ((current?.revision ?? 0) !== body.revision)
        throw new ConflictException('Actualisez la fiche client.');
      if (current?.buyer === buyer) return;
      if (current)
        await b.BillingProfile.where({ companyId }).updateAndCount({
          buyer,
          revision: current.revision + 1,
          approvedAt: null,
          approvedBy: null,
          taxMode: null,
          rateBps: null,
          basis: null,
        });
      else await b.BillingProfile.create({ companyId, buyer });
      await b.BillingEvent.create({
        companyId,
        requestId: body.requestId,
        actorId: user.sub,
        action: 'PROFILE',
        detail: JSON.stringify({ revision: body.revision + 1 }),
      });
    });
  }

  @Post('platform/billing/invoices/issuer')
  async saveIssuer(
    @ActiveUser() user: ActiveUserData,
    @Body() body: { party: Party; paymentDays: number; revision: number },
  ) {
    await this.platform(user, 'billing.tax.manage');
    const data = party(body?.party, true);
    const { paymentDays } = body;
    if (!Number.isInteger(paymentDays) || paymentDays < 0 || paymentDays > 365)
      throw new BadRequestException('Délai de paiement invalide.');
    const table = this.prisma.db.orm.billing.BillingIssuer;
    const id = 'platform';
    const current = await table.where({ id }).first();
    const changes = {
      seller: JSON.stringify(data),
      paymentDays,
      updatedBy: user.sub,
    };
    if (!current && body.revision === 0)
      return table.create({ id, ...changes });
    if (
      !current ||
      current.revision !== body.revision ||
      JSON.parse(current.seller).vat !== data.vat
    )
      throw new ConflictException(
        'Actualisez la fiche. Le numéro de TVA de l’émetteur est fixe.',
      );
    const count = await table
      .where({ id, revision: body.revision })
      .updateAndCount({ ...changes, revision: body.revision + 1 });
    if (!count) throw new ConflictException();
    return { saved: true };
  }

  @Post('companies/:companyId/billing/payments/:invoiceId')
  @CompanyAccess({ permissions: ['invoice.read', 'invoice.pay'] })
  async pay(
    @ActiveUser() user: ActiveUserData,
    @Param('invoiceId') invoiceId: string,
    @Body() body: PaymentRequest,
  ) {
    checkKey(body?.requestId);
    return payment(
      this.prisma.db,
      user.companyAccess!.companyId,
      invoiceId,
      user.sub,
      'PAY',
      body,
    );
  }

  @Post('companies/:companyId/billing/payments/:invoiceId/resume')
  @CompanyAccess({ permissions: ['invoice.read', 'invoice.pay'] })
  async resume(
    @ActiveUser() user: ActiveUserData,
    @Param('invoiceId') invoiceId: string,
  ) {
    const companyId = user.companyAccess!.companyId;
    const db = this.prisma.db;
    const pending = await db.orm.billing.PaymentAttempt.where({
      companyId,
      invoiceId,
      status: 'PENDING',
      provider: 'STRIPE_TEST',
    }).first();
    if (!pending) throw new NotFoundException();
    return syncAttempt(db, pending);
  }

  @Post('platform/billing/invoices/:companyId/refunds/:invoiceId')
  async refund(
    @ActiveUser() user: ActiveUserData,
    @Param('companyId') companyId: string,
    @Param('invoiceId') invoiceId: string,
    @Body() body: PaymentRequest,
  ) {
    await this.platform(user, 'billing.invoice.read');
    await this.platform(user, 'billing.payment.refund');
    checkKey(body?.requestId);
    return payment(
      this.prisma.db,
      companyId,
      invoiceId,
      user.sub,
      'REFUND',
      body,
    );
  }

  @Post('platform/billing/invoices/:companyId/payment-policy')
  async grace(
    @ActiveUser() user: ActiveUserData,
    @Param('companyId') companyId: string,
    @Body() body: { requestId: string; graceDays: number | null },
  ) {
    await this.platform(user, 'billing.invoice.read');
    await this.platform(user, 'billing.payment.manage');
    checkKey(body?.requestId);
    const { graceDays, requestId } = body;
    if (
      paymentMode() === 'OFF' ||
      (graceDays !== null &&
        (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > 90))
    )
      throw new BadRequestException();
    return this.prisma.db.transaction(async (tx) => {
      await lockCompany(tx, companyId);
      const b = tx.orm.billing;
      const detail = JSON.stringify({ graceDays });
      const previous = await b.BillingEvent.where({
        companyId,
        requestId,
      }).first();
      if (previous) {
        if (
          previous.actorId !== user.sub ||
          previous.action !== 'GRACE' ||
          previous.detail !== detail
        )
          throw new ConflictException();
        return previous;
      }
      const sub = await b.Subscription.where({ companyId }).first();
      if (!sub) throw new NotFoundException();
      await b.Subscription.where({ companyId }).updateAndCount({ graceDays });
      const event = await b.BillingEvent.create({
        companyId,
        requestId,
        actorId: user.sub,
        action: 'GRACE',
        detail,
      });
      await reconcileDebt(tx, companyId);
      return event;
    });
  }

  @Post('platform/billing/invoices/:companyId/:action')
  async fiscalAction(
    @ActiveUser() user: ActiveUserData,
    @Param('companyId') companyId: string,
    @Param('action') action: string,
    @Body()
    body: {
      requestId: string;
      revision: number;
      issuerRevision: number;
      taxMode: string;
      rateBps: number;
      basis: string;
      invoiceId: string;
      netCents: number;
      expectedBalance: number;
      reason: string;
    },
  ) {
    if (!['tax', 'credit', 'issue'].includes(action))
      throw new BadRequestException();
    await this.platform(user, 'billing.invoice.read');
    await this.platform(
      user,
      action === 'tax'
        ? 'billing.tax.manage'
        : action === 'credit'
          ? 'billing.invoice.credit'
          : 'billing.invoice.issue',
    );
    checkKey(body?.requestId);
    return this.prisma.db.transaction(async (tx) => {
      await lockCompany(tx, companyId);
      if (action !== 'tax') {
        if (typeof body.invoiceId !== 'string') throw new BadRequestException();
        const result = await adjust(tx, companyId, user.sub, action, body);
        await reconcileDebt(tx, companyId);
        return result;
      }
      const { taxMode, rateBps } = body;
      if (
        !['S', 'E', 'AE'].includes(taxMode) ||
        !Number.isInteger(rateBps) ||
        rateBps > 10000 ||
        (taxMode === 'S' ? rateBps <= 0 : rateBps !== 0)
      )
        throw new BadRequestException('Régime et taux incompatibles.');
      const basis = taxMode === 'S' ? '' : field(body.basis);
      const b = tx.orm.billing;
      const current = await b.BillingProfile.where({ companyId }).first();
      if (!current || current.revision !== body.revision)
        throw new ConflictException('Actualisez la fiche client.');
      const changes = {
        taxMode,
        rateBps,
        basis,
        revision: current.revision + 1,
      };
      await b.BillingProfile.where({ companyId }).updateAndCount({
        ...changes,
        approvedBy: user.sub,
        approvedAt: new Date(),
      });
      return b.BillingEvent.create({
        companyId,
        actorId: user.sub,
        requestId: body.requestId,
        action: 'TAX',
        detail: JSON.stringify(changes),
      });
    });
  }

  @Get('companies/:companyId/billing/documents/:number')
  @CompanyAccess({ permissions: ['invoice.read'] })
  async companyDocument(
    @ActiveUser() user: ActiveUserData,
    @Param('number') number: string,
  ) {
    const doc = await this.prisma.db.orm.billing.FiscalDocument.where({
      number,
      companyId: user.companyAccess!.companyId,
    }).first();
    if (!doc) throw new NotFoundException();
    return { xml: ubl(doc) };
  }

  @Get('platform/billing/invoices/documents/:number')
  async platformDocument(
    @ActiveUser() user: ActiveUserData,
    @Param('number') number: string,
  ) {
    await this.platform(user, 'billing.invoice.read');
    const doc = await this.prisma.db.orm.billing.FiscalDocument.where({
      number,
    }).first();
    if (!doc) throw new NotFoundException();
    return { xml: ubl(doc) };
  }

  @Post('platform/billing/plans')
  async publish(
    @ActiveUser() user: ActiveUserData,
    @Body() body: { priceId: string; cents: number; requestId: string },
  ) {
    await this.platform(user, 'billing.catalog.publish');
    checkKey(body?.requestId);
    if (
      !Number.isSafeInteger(body.cents) ||
      body.cents < 1 ||
      body.cents > 2147483647
    )
      throw new BadRequestException();
    const prices = this.prisma.db.orm.billing.Price;
    const previous = await prices.where({ id: body.requestId }).first();
    if (previous && previous.publishedBy === user.sub) return previous;
    const source = currentPrices(await prices.all(), new Date()).find(
      (p) => p.id === body.priceId,
    );
    if (!source || previous) throw new ConflictException();
    const { plan, name, features, cycle } = source;
    return prices.create({
      id: body.requestId,
      plan,
      name,
      features,
      cycle,
      cents: body.cents,
      publishedBy: user.sub,
    });
  }

  @Post('platform/billing/subscriptions/:companyId/policy')
  async policy(
    @ActiveUser() user: ActiveUserData,
    @Param('companyId') companyId: string,
    @Body()
    body: {
      guestLimit: number;
      exemptLimit: number;
      maxFreeDays: number;
      requestId: string;
      reason: string;
    },
  ) {
    await this.platform(user, 'billing.subscription.manage');
    checkKey(body?.requestId);
    const { guestLimit, exemptLimit, maxFreeDays, reason, requestId } = body;
    if (
      ![guestLimit, exemptLimit, maxFreeDays].every(
        (n) => Number.isSafeInteger(n) && n >= 0 && n <= 2147483647,
      ) ||
      ((guestLimit || exemptLimit) && !maxFreeDays) ||
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.length > 500
    )
      throw new BadRequestException();
    return this.prisma.db.transaction(async (tx) => {
      await tx.query(
        tx.raw
          .sql`SELECT id FROM organization."Company" WHERE id=${companyId} FOR UPDATE`
          .returnsRow({ id: 'pg/text@1' })
          .build(),
      );
      const b = tx.orm.billing;
      const sub = await b.Subscription.where({ companyId }).first();
      if (!sub) throw new BadRequestException();
      const terms = { guestLimit, exemptLimit, maxFreeDays };
      const detail = JSON.stringify({ ...terms, reason });
      const previous = await b.BillingEvent.where({
        companyId,
        requestId,
      }).first();
      if (previous) {
        if (previous.actorId !== user.sub || previous.detail !== detail)
          throw new ConflictException();
        return previous;
      }
      const now = new Date();
      const free = (
        await b.License.where({ companyId, revokedAt: null }).all()
      ).filter((l) => l.category !== 'PAID' && currentLicense(l, now));
      if (
        free.filter((l) => l.category === 'GUEST').length > guestLimit ||
        free.filter((l) => l.category === 'EXEMPT').length > exemptLimit ||
        free.some(
          (l) =>
            l.expiresAt &&
            +l.expiresAt - +l.assignedAt > maxFreeDays * 86400000,
        )
      )
        throw new ConflictException(
          'Retirez les exemptions incompatibles avant de réduire ces limites.',
        );
      await b.Subscription.where({ companyId }).updateAndCount({
        ...terms,
        revision: sub.revision + 1,
      });
      return b.BillingEvent.create({
        companyId,
        requestId,
        actorId: user.sub,
        action: 'POLICY',
        detail,
      });
    });
  }

  @Get('billing/scopes')
  async scopes(@ActiveUser() user: ActiveUserData) {
    const db = this.prisma.db;
    return db.query(
      db.raw.sql`
      WITH RECURSIVE scopes AS (
        SELECT a."companyId",a."structureId",a.scope FROM iam."RoleAssignment" a
        JOIN iam."Membership" m ON m.id=a."membershipId" AND m."companyId"=a."companyId"
        JOIN iam."Role" r ON r.id=a."roleId" AND r.active
        JOIN iam."RolePermission" rp ON rp."roleId"=r.id
        JOIN iam."Permission" p ON p.id=rp."permissionId" AND p.code='license.read'
        WHERE m."userId"=${user.sub} AND m.status='ACTIVE' AND a.active
        AND NOT EXISTS(SELECT 1 FROM billing."License" l WHERE l."membershipId"=m.id AND l.category<>'PAID' AND l."revokedAt" IS NULL) AND a."revokedAt" IS NULL
        AND a.scope IN ('STRUCTURE','SUBTREE') AND a."validFrom"<=now() AND (a."validUntil" IS NULL OR a."validUntil">now())
        AND m."validFrom"<=now() AND (m."validUntil" IS NULL OR m."validUntil">now())
        UNION
        SELECT s."companyId",s.id,a.scope FROM scopes a JOIN organization."Structure" s
        ON s."parentId"=a."structureId" AND s."companyId"=a."companyId"
        JOIN organization."Structure" parent ON parent.id=a."structureId"
        WHERE a.scope='SUBTREE' AND parent.active AND parent."archivedAt" IS NULL
        AND parent."validFrom"<=now() AND (parent."validUntil" IS NULL OR parent."validUntil">now())
      )
      SELECT DISTINCT s.id,s."companyId",s.name,c."legalName" FROM scopes a
      JOIN organization."Structure" s ON s.id=a."structureId"
      JOIN organization."Company" c ON c.id=s."companyId" AND c.status='ACTIVE'
      WHERE s.active AND s."archivedAt" IS NULL AND s."validFrom"<=now() AND (s."validUntil" IS NULL OR s."validUntil">now())
    `
        .returnsRow({
          id: 'pg/text@1',
          companyId: 'pg/text@1',
          name: 'pg/text@1',
          legalName: 'pg/text@1',
        })
        .build(),
    );
  }

  @Get('billing')
  async companies(@ActiveUser() user: ActiveUserData) {
    const db = this.prisma.db;
    return db.query(
      db.raw.sql`
      SELECT DISTINCT c.id,c."legalName" FROM organization."Company" c
      JOIN iam."Membership" m ON m."companyId"=c.id
      JOIN iam."RoleAssignment" a ON a."membershipId"=m.id AND a."companyId"=c.id
      JOIN iam."Role" r ON r.id=a."roleId" AND r."companyId"=c.id AND r.active AND r.level='COMPANY'
      JOIN iam."RolePermission" rp ON rp."roleId"=r.id AND rp."companyId"=c.id
      JOIN iam."Permission" p ON p.id=rp."permissionId" AND p.context='COMPANY'
      WHERE m."userId"=${user.sub} AND m.status='ACTIVE' AND c.status='ACTIVE'
      AND m."validFrom"<=now() AND (m."validUntil" IS NULL OR m."validUntil">now())
      AND NOT EXISTS(SELECT 1 FROM billing."License" l WHERE l."membershipId"=m.id AND l.category<>'PAID' AND l."revokedAt" IS NULL)
      AND a.scope='COMPANY' AND a.active AND a."revokedAt" IS NULL
      AND a."validFrom"<=now() AND (a."validUntil" IS NULL OR a."validUntil">now())
      AND p.code IN ('subscription.read','license.read','invoice.read')
      ORDER BY c."legalName"`
        .returnsRow({ id: 'pg/text@1', legalName: 'pg/text@1' })
        .build(),
    );
  }

  @Get([
    'companies/:companyId/billing',
    'companies/:companyId/structures/:structureId/billing',
  ])
  @CompanyAccess()
  async overview(@ActiveUser() user: ActiveUserData) {
    const { companyId, structureId } = user.companyAccess!;
    const permissions = user.companyAccess!.permissions.filter(
      (code) =>
        !structureId ||
        [
          'license.read',
          'license.assign',
          'license.revoke',
          'license.request',
          'license.allocate',
        ].includes(code),
    );
    const db = this.prisma.db;
    const { billing } = db.orm;
    const read = permissions.includes('subscription.read');
    const manage = permissions.includes('license.read');
    const invoice = permissions.includes('invoice.read');
    if (!read && !manage && !invoice) throw new ForbiddenException();
    const subscription =
      read || manage
        ? await billing.Subscription.where({ companyId }).first()
        : null;
    const prices = read ? await billing.Price.all() : [];
    const licenses =
      read || manage
        ? await billing.License.where({ companyId, revokedAt: null }).all()
        : [];
    const now = new Date();
    const structures = manage
      ? await db.orm.organization.Structure.where({ companyId }).all()
      : [];
    const quotas = manage
      ? await billing.SeatQuota.where({ companyId }).all()
      : [];
    const pools = allocation(
      subscription?.seats ?? 0,
      structures,
      quotas,
      licenses,
      now,
    );
    const local = structureId
      ? pools.local.find((s) => s.id === structureId)
      : null;
    if (structureId && !local) throw new ForbiddenException();
    const used = local
      ? local.assigned
      : licenses.filter((l) => l.category === 'PAID').length;
    const free = licenses.filter(
      (l) => l.category !== 'PAID' && currentLicense(l, now),
    );
    const delegations =
      manage && !local && permissions.includes('license.delegate')
        ? await db.query(
            db.raw.sql`
      SELECT a.id,a."membershipId",a."structureId",a.scope FROM iam."RoleAssignment" a JOIN iam."Role" r ON a."roleId"=r.id
      WHERE a."companyId"=${companyId} AND a.active AND a."revokedAt" IS NULL AND r.code LIKE 'LIC-DELEGATE-%'
    `
              .returnsRow({
                id: 'pg/text@1',
                membershipId: 'pg/text@1',
                structureId: 'pg/text@1',
                scope: 'pg/text@1',
              })
              .build(),
          )
        : [];

    const members = manage
      ? await db.query(
          db.raw.sql`
      SELECT m.id, m.status, u.email FROM iam."Membership" m
      JOIN public."User" u ON u.id=m."userId" WHERE m."companyId"=${companyId}
      AND (NULLIF(${structureId ?? ''},'') IS NULL OR EXISTS(
        SELECT 1 FROM hr."Worker" w JOIN hr."Assignment" a ON a."workerId"=w.id AND a."companyId"=w."companyId"
        WHERE w."membershipId"=m.id AND w."companyId"=m."companyId" AND a."structureId"=${structureId ?? ''}
        AND a."validFrom"<=now() AND (a."validUntil" IS NULL OR a."validUntil">now())))
      ORDER BY u.email`
            .returnsRow({
              id: 'pg/text@1',
              status: 'pg/text@1',
              email: 'pg/text@1',
            })
            .build(),
        )
      : [];
    const company = await db.orm.organization.Company.where({
      id: companyId,
    }).first();
    return {
      companyId,
      membershipId: user.companyAccess!.membershipId,
      name: local ? local.name : company?.legalName,
      local,
      delegations,
      central: manage && !local ? pools.central : null,
      structures: manage
        ? pools.local.filter(
            (s) =>
              !local ||
              (permissions.includes('license.allocate') &&
                s.parentId === local.id),
          )
        : [],
      policy:
        manage && !local && subscription
          ? {
              guestLimit: subscription.guestLimit,
              exemptLimit: subscription.exemptLimit,
              maxFreeDays: subscription.maxFreeDays,
              guests: free.filter((l) => l.category === 'GUEST').length,
              exempt: free.filter((l) => l.category === 'EXEMPT').length,
            }
          : null,
      permissions,
      subscription: read ? subscription : null,
      used,
      available: local ? local.available : (subscription?.seats ?? 0) - used,
      prices: currentPrices(prices, new Date()),
      contract: prices.find((p) => p.id === subscription?.priceId),
      next: prices.find((p) => p.id === subscription?.nextPriceId),
      members: members.map((m) => ({
        ...m,
        license: licenses
          .filter(
            (l) =>
              l.membershipId === m.id && (!local || currentLicense(l, now)),
          )
          .map((l) =>
            local && l.structureId !== structureId
              ? { category: 'OTHER' }
              : { ...l, expired: !currentLicense(l, now) },
          )[0],
      })),
      profile: invoice
        ? await billing.BillingProfile.where({ companyId }).first()
        : null,
      documents: invoice
        ? await billing.FiscalDocument.where({ companyId }).all()
        : [],
      payments: invoice ? await paymentSummary(db, companyId) : undefined,
      invoices: invoice ? await billing.Invoice.where({ companyId }).all() : [],
      history:
        read || (!local && permissions.includes('license.allocate'))
          ? (
              await billing.BillingEvent.where(
                read ? { companyId } : { companyId, action: 'REQUEST' },
              )
                .orderBy((e) => e.createdAt.desc())
                .all()
            ).map(({ id, createdAt, actorId, action, detail }) => {
              const request = action === 'REQUEST' ? JSON.parse(detail) : null;
              return {
                id,
                createdAt,
                actorId,
                action,
                request: request
                  ? { structureId: request.structureId, seats: request.seats }
                  : null,
              };
            })
          : [],
    };
  }

  @Post([
    'companies/:companyId/billing/:command',
    'companies/:companyId/structures/:structureId/billing/:command',
  ])
  @CompanyAccess()
  async change(
    @ActiveUser() user: ActiveUserData,
    @Param('command') command: string,
    @Body() body: Order & { membershipId: string },
  ) {
    const { companyId, structureId = null } = user.companyAccess!;
    const actorId = user.sub;
    const permissions: Record<string, string> = {
      assign: 'license.assign',
      revoke: 'license.revoke',
      convert: 'license.assign',
      quota: 'license.allocate',
      request: 'license.request',
      delegate: 'license.delegate',
      undelegate: 'license.delegate',
      quote: 'subscription.read',
      accept: 'subscription.read',
      'cancel-renewal': 'subscription.read',
    };
    if (!body || !Object.prototype.hasOwnProperty.call(permissions, command))
      throw new BadRequestException();
    if (
      structureId &&
      !['assign', 'revoke', 'quota', 'request'].includes(command)
    )
      throw new ForbiddenException();
    const { requestId, membershipId, targetId } = body;
    if (command !== 'quote') checkKey(requestId);
    const license = ['assign', 'revoke', 'convert'].includes(command);
    requirePermission(user, permissions[command]);
    if (structureId) requirePermission(user, 'license.read');
    return this.prisma.db.transaction(async (tx) => {
      // Serialize even the first subscription and the last available seat.
      const [company] = await tx.query(
        tx.raw.sql`
        SELECT "legalName" FROM organization."Company" WHERE id=${companyId} AND status='ACTIVE' FOR UPDATE
      `
          .returnsRow({ legalName: 'pg/text@1' })
          .build(),
      );
      if (!company) throw new ForbiddenException();
      const { billing, iam } = tx.orm;
      const sub = await billing.Subscription.where({ companyId }).first();
      const now = new Date();
      const key = { companyId, requestId };
      const fingerprint = JSON.stringify([
        command,
        structureId,
        membershipId,
        targetId,
        body.category,
        body.days,
        body.reason,
        body.seats,
        body.assignmentId,
        body.subtree,
        body.distribute,
        body.preview,
      ]);
      if (command !== 'quote') {
        const existing = await billing.BillingEvent.where(key).first();
        if (existing) {
          if (
            existing.actorId !== actorId ||
            JSON.parse(existing.detail).fingerprint !== fingerprint
          )
            throw new ConflictException();
          return existing;
        }
      }
      const licenses = await billing.License.where({
        companyId,
        revokedAt: null,
      }).all();
      const used = licenses.filter((l) => l.category === 'PAID').length;
      const structures = await tx.orm.organization.Structure.where({
        companyId,
      }).all();
      const quotas = await billing.SeatQuota.where({ companyId }).all();
      const pools = allocation(
        sub?.seats ?? 0,
        structures,
        quotas,
        licenses,
        now,
      );
      const local = pools.local.find((s) => s.id === structureId);
      if (structureId && !local?.active) throw new ForbiddenException();
      const record = async (action: string, data: object) => {
        const event = await billing.BillingEvent.create({
          ...key,
          actorId,
          action,
          detail: JSON.stringify({ fingerprint, ...data }),
        });
        await notifyEvent(tx, event, sub, used, local?.name, pools.minimum);
        return event;
      };
      if (command === 'quota' || command === 'request') {
        if (
          !sub ||
          !Number.isSafeInteger(body.seats) ||
          body.seats < 0 ||
          body.seats > 2147483647
        )
          throw new BadRequestException();
        if (command === 'request') {
          if (!structureId || !body.seats) throw new BadRequestException();
          return record('REQUEST', { structureId, seats: body.seats });
        }
        const target = pools.local.find((s) => s.id === targetId);
        if (
          !target ||
          (!target.active && body.seats > 0) ||
          (local && (!local.limit || target.parentId !== local.id))
        )
          throw new ForbiddenException();
        const next = { companyId, structureId: target.id, seats: body.seats };
        const others = quotas.filter((q) => q.structureId !== target.id);
        if (
          !allocation(sub.seats, structures, [...others, next], licenses, now)
            .valid
        )
          throw new ConflictException(
            'Quota insuffisant pour les réservations ou les licences en cours.',
          );
        if (others.length === quotas.length)
          await billing.SeatQuota.create(next);
        else
          await billing.SeatQuota.where({
            companyId,
            structureId: target.id,
          }).updateAndCount({ seats: body.seats });
        return record('QUOTA', next);
      }
      if (command === 'delegate' || command === 'undelegate') {
        requirePermission(user, 'role.assign');
        if (command === 'undelegate') {
          if (typeof body.assignmentId !== 'string')
            throw new BadRequestException();
          const grant = await iam.RoleAssignment.where({
            companyId,
            id: body.assignmentId,
          }).first();
          if (!grant || grant.revokedAt) throw new ConflictException();
          const role = await iam.Role.where({
            companyId,
            id: grant.roleId,
          }).first();
          if (!role?.code.startsWith('LIC-DELEGATE-'))
            throw new ForbiddenException();
          const origin = await billing.BillingEvent.where({
            companyId,
            requestId: role.code.slice('LIC-DELEGATE-'.length),
            action: 'DELEGATE',
          }).first();
          if (!origin || JSON.parse(origin.detail).assignmentId !== grant.id)
            throw new ForbiddenException();
          await iam.RoleAssignment.where({
            companyId,
            id: grant.id,
          }).updateAndCount({ active: false, revokedAt: now });
          return record('UNDELEGATE', { assignmentId: grant.id });
        }
        const scope = body.subtree === true ? 'SUBTREE' : 'STRUCTURE';
        const actions = [
          'license.read',
          'license.assign',
          'license.revoke',
          'license.request',
        ];
        if (body.distribute === true) actions.push('license.allocate');
        for (const code of actions) requirePermission(user, code);
        if (
          typeof membershipId !== 'string' ||
          typeof targetId !== 'string' ||
          !pools.local.some((s) => s.id === targetId && s.active)
        )
          throw new BadRequestException();
        const member = await iam.Membership.where({
          companyId,
          id: membershipId,
        }).first();
        if (
          !member ||
          member.status !== 'ACTIVE' ||
          !activeAt(member, now) ||
          member.userId === actorId
        )
          throw new ForbiddenException();
        const existing = await tx.query(
          tx.raw.sql`
          SELECT a.id FROM iam."RoleAssignment" a JOIN iam."Role" r ON r.id=a."roleId"
          WHERE a."companyId"=${companyId} AND a."membershipId"=${membershipId} AND a."structureId"=${targetId}
            AND a.active AND a."revokedAt" IS NULL AND r.code LIKE 'LIC-DELEGATE-%'
          LIMIT 1`
            .returnsRow({ id: 'pg/text@1' })
            .build(),
        );
        if (existing.length)
          throw new ConflictException(
            'Une délégation existe déjà pour ce membre et cette structure.',
          );
        const role = await iam.Role.create({
          companyId,
          code: 'LIC-DELEGATE-' + requestId,
          name: 'Gestion des licences ' + requestId,
          level: 'STRUCTURE',
        });
        for (const code of actions) {
          const permission = await iam.Permission.where({
            code,
            context: 'COMPANY',
          }).first();
          if (!permission) throw new ConflictException('Catalogue incomplet.');
          await iam.RolePermission.create({
            companyId,
            roleId: role.id,
            permissionId: permission.id,
          });
        }
        const grant = await iam.RoleAssignment.create({
          companyId,
          roleId: role.id,
          membershipId,
          structureId: targetId,
          scope,
          grantedById: actorId,
        });
        return record('DELEGATE', {
          membershipId,
          targetId,
          scope,
          actions,
          assignmentId: grant.id,
        });
      }
      if (license) {
        if (!sub || typeof membershipId !== 'string')
          throw new BadRequestException();
        const member = await iam.Membership.where({
          companyId,
          id: membershipId,
        }).first();
        if (!member) throw new ForbiddenException();
        if (structureId) {
          const worker = await tx.orm.hr.Worker.where({
            companyId,
            membershipId,
          }).first();
          if (
            !worker ||
            !(
              await tx.orm.hr.Assignment.where({
                companyId,
                workerId: worker.id,
                structureId,
              }).all()
            ).some((a) => activeAt(a, now))
          )
            throw new ForbiddenException();
        }
        const where = { companyId, membershipId };
        const old = await billing.License.where(where).first();
        const active = old && currentLicense(old, now);
        if (local && active && old.structureId !== structureId)
          throw new ForbiddenException();
        if (command === 'revoke') {
          if (!old || old.revokedAt) throw new ConflictException();
          if (old.category !== 'PAID')
            requirePermission(user, 'license.exempt');
          await billing.License.where(where).updateAndCount({ revokedAt: now });
          return record(command, {
            membershipId,
            structureId: old.structureId,
            category: old.category,
            at: now,
          });
        }
        if (
          !['ACTIVE', 'TRIAL'].includes(sub.status) ||
          sub.starts > now ||
          sub.ends <= now ||
          member.status !== 'ACTIVE' ||
          !activeAt(member, now)
        )
          throw new ConflictException('Contrat ou membre inactif.');
        const category = body.category ?? 'PAID';
        if (command === 'convert') {
          requirePermission(user, 'license.exempt');
          requirePermission(user, 'license.revoke');
          if (!active || old.category === 'PAID' || category !== 'PAID')
            throw new ConflictException();
        } else if (active)
          throw new ConflictException('Licence déjà attribuée.');
        let expiresAt: Date | null = null;
        let reason: string | null = null;
        if (category === 'PAID') {
          if (
            used >= sub.seats ||
            !pools.valid ||
            (local ?? pools.central).available < 1
          )
            throw new ConflictException(
              'Aucune place disponible dans ce quota.',
            );
        } else {
          if (
            local ||
            !['GUEST', 'EXEMPT'].includes(category) ||
            member.userId === actorId
          )
            throw new ForbiddenException();
          requirePermission(user, 'license.exempt');
          const limit = category === 'GUEST' ? sub.guestLimit : sub.exemptLimit;
          if (
            licenses.filter(
              (l) => l.category === category && currentLicense(l, now),
            ).length >= limit
          )
            throw new ConflictException('Plafond contractuel atteint.');
          if (
            typeof body.days !== 'number' ||
            !Number.isSafeInteger(body.days) ||
            body.days < 1 ||
            body.days > sub.maxFreeDays ||
            typeof body.reason !== 'string' ||
            !body.reason.trim() ||
            body.reason.length > 500
          )
            throw new BadRequestException('Durée ou justification invalide.');
          expiresAt = new Date(
            Math.min(+sub.ends, +now + body.days * 86400000),
          );
          reason = body.reason.trim();
        }
        const changes = {
          assignedAt: now,
          revokedAt: null,
          structureId,
          category,
          expiresAt,
          reason,
        };
        if (old) await billing.License.where(where).updateAndCount(changes);
        else await billing.License.create({ ...where, ...changes });
        return record(command, { membershipId, ...changes });
      }
      if (command === 'cancel-renewal') {
        requirePermission(user, 'subscription.change');
        if (!sub?.nextPriceId || sub.ends <= now) throw new ConflictException();
        await billing.Subscription.where({ companyId }).updateAndCount({
          nextSeats: null,
          nextPriceId: null,
          revision: sub.revision + 1,
        });
        return record('CANCEL_RENEWAL', { at: now, ends: sub.ends });
      }
      if (sub?.nextPriceId && sub.ends <= now)
        throw new ConflictException('Renouvellement en cours.');
      const prices = await billing.Price.all();
      const price = prices.find((p) => p.id === body.priceId);
      if (
        !price ||
        ((price.id !== sub?.priceId ||
          sub.status !== 'ACTIVE' ||
          sub.ends <= now) &&
          !currentPrices(prices, now).includes(price))
      )
        throw new ConflictException('Tarif indisponible');
      let at = now;
      if (command === 'accept') {
        requirePermission(
          user,
          sub && sub.status !== 'TRIAL' && sub.status !== 'EXPIRED'
            ? 'subscription.change'
            : 'subscription.accept',
        );

        try {
          at = new Date(JSON.parse(body.preview).at);
        } catch {
          throw new BadRequestException();
        }
        if (
          !Number.isFinite(+at) ||
          at > now ||
          now.toISOString().slice(0, 10) !== at.toISOString().slice(0, 10)
        )
          throw new ConflictException();
      }
      const base = quote(sub, price, body.seats, at, body.trial === true);
      const profile = await billing.BillingProfile.where({ companyId }).first();
      const line = base
        ? { ...base, tax: taxPreview(profile, base.totalCents) }
        : null;
      if (
        !line ||
        line.expires <= now ||
        line.ends <= now ||
        (line.action !== 'SCHEDULE' &&
          body.seats < Math.max(used, pools.minimum))
      )
        throw new ConflictException(
          'Conditions incompatibles ou devis expiré.',
        );
      if (command === 'quote') return line;
      if (
        body.preview !== JSON.stringify(line) ||
        (sub && sub.ends <= now && at < sub.ends)
      )
        throw new ConflictException('Refaites la simulation.');
      const { priceId, seats, starts, ends, action, totalCents } = line;
      const terms = {
        priceId,
        seats,
        starts,
        ends,
        status: action === 'TRIAL' ? 'TRIAL' : 'ACTIVE',
      };
      if (!sub) await billing.Subscription.create({ companyId, ...terms });
      else {
        const changes =
          action === 'SCHEDULE'
            ? { nextPriceId: priceId, nextSeats: seats }
            : action === 'INCREASE'
              ? { seats }
              : { ...terms, nextSeats: null, nextPriceId: null };
        await billing.Subscription.where({ companyId }).updateAndCount({
          ...changes,
          revision: sub.revision + 1,
        });
      }
      const event = await record(action, { line });
      if (action === 'START' || action === 'INCREASE') {
        const invoice = await billing.Invoice.create({
          companyId,
          eventId: event.id,
          line: JSON.stringify({ ...company, ...line }),
          totalCents,
        });
        await issue(tx, invoice, event.id);
      }
      return event;
    });
  }
}
