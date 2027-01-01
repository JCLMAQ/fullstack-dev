// Run only against a disposable migrated database with the enterprise catalogue seeded.
const { Reflector } = require('@nestjs/core');
const {
  ExecutionContextHost,
} = require('@nestjs/core/helpers/execution-context-host');
const {
  CompanyAccessGuard,
  CompanyAccess,
} = require('./src/lib/authorization/company-access.ts');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const {
  createPrisma8Client,
} = require('../../prisma/src/lib/prisma8-client.ts');
const { BillingController } = require('./src/lib/billing.controller.ts');
const { BillingInbox, BillingAlerts } = require('./src/lib/billing-inbox.ts');
const { deadlines } = require('./src/lib/billing-notifications.ts');
const { BillingRenewal } = require('./src/lib/billing-renewal.ts');

test('Risk-Mgt 1.2 — abonnement, licences, fiscalité et paiements', async (t) => {
  process.env.NODE_ENV = 'test';
  process.env.BILLING_PAYMENT_MODE = 'LOCAL';
  const url = process.env.BILLING_TEST_URL;
  assert.equal(new URL(url).hostname, '127.0.0.1');
  const db = await createPrisma8Client(url);
  try {
    const { iam, organization, public: shared, billing } = db.orm;
    const api = new BillingController({ db });
    const email = randomUUID() + '@example.test';
    const { id: companyId } = await shared.Organization.create({
      name: randomUUID(),
      emailITAdmin: email,
    });
    await organization.Company.create({
      id: companyId,
      code: companyId,
      legalName: 'Test',
    });
    const members = [];
    for (let i = 0; i < 2; i++) {
      const { id: userId } = await shared.User.create({
        Orgs: (orgs) => orgs.connect({ id: companyId }),
        email: randomUUID() + '@example.test',
      });
      members.push(
        await iam.Membership.create({
          companyId,
          userId,
          kind: 'INTERNAL',
          status: 'ACTIVE',
        }),
      );
    }
    const user = {
      sub: members[0].userId,
      companyAccess: {
        companyId,
        permissions: [
          'subscription.read',
          'subscription.accept',
          'subscription.change',
          'invoice.read',
          'license.assign',
          'license.revoke',
          'license.read',
        ],
      },
    };
    const inbox = new BillingInbox({ db });
    const managerRole = await iam.Role.create({
      companyId,
      code: 'CENTRAL',
      name: 'Central',
      level: 'COMPANY',
    });
    for (const code of [
      'license.exempt',
      'license.read',
      'license.allocate',
      'invoice.read',
      'subscription.read',
    ]) {
      const p = await iam.Permission.where({ code }).first();
      await iam.RolePermission.create({
        companyId,
        roleId: managerRole.id,
        permissionId: p.id,
      });
    }
    const centralGrant = await iam.RoleAssignment.create({
      companyId,
      roleId: managerRole.id,
      membershipId: members[0].id,
      scope: 'COMPANY',
      grantedById: user.sub,
    });
    const notices = async (text) =>
      (await inbox.list(user)).filter((n) => n.message.includes(text));
    const view = () => api.overview(user);
    const order = {
      priceId: (await view()).prices.find(
        (p) => p.plan === 'ESSENTIAL' && p.cycle === 'MONTH',
      ).id,
      seats: 1,
      requestId: randomUUID(),
    };
    order.preview = JSON.stringify(await api.change(user, 'quote', order));
    const accepted = await api.change(user, 'accept', order);
    assert.equal((await api.change(user, 'accept', order)).id, accepted.id);
    assert.equal((await notices('nouvelle facture')).length, 1);
    const assign = (membershipId) =>
      api.change(user, 'assign', { membershipId, requestId: randomUUID() });
    await assert.rejects(assign(randomUUID()), { status: 403 });
    const results = await Promise.allSettled(members.map((m) => assign(m.id)));
    assert.equal(
      results.filter((r) => r.status === 'fulfilled').length,
      1,
      JSON.stringify(results),
    );
    const state = await view();
    assert.equal((await notices('Quota épuisé')).length, 1);
    assert.equal(state.used, 1);
    assert.equal(state.available, 0);
    assert.equal(state.invoices.length, 1);
    await api.change(user, 'revoke', {
      membershipId: state.members.find((m) => m.license).id,
      requestId: randomUUID(),
    });
    await assign(members[1].id);
    const role = await iam.Role.create({
      companyId,
      code: 'TEST',
      name: 'test',
      level: 'COMPANY',
    });
    for (const code of ['risk.read', 'risk.update', 'subscription.read']) {
      const permission = await iam.Permission.where({ code }).first();
      await iam.RolePermission.create({
        companyId,
        roleId: role.id,
        permissionId: permission.id,
      });
    }
    const licensed = members[1];
    await iam.RoleAssignment.create({
      companyId,
      roleId: role.id,
      scope: 'COMPANY',
      membershipId: licensed.id,
      grantedById: user.sub,
    });
    assert.equal(
      (await api.companies({ sub: licensed.userId }))[0].id,
      companyId,
    );
    const guard = new CompanyAccessGuard(new Reflector(), { db });
    const allowed = (feature, permission = 'risk.read') => {
      class Resource {}
      CompanyAccess({ permissions: [permission], feature })(Resource);
      return guard.canActivate(
        new ExecutionContextHost(
          [{ params: { companyId }, user: { sub: licensed.userId } }],
          Resource,
          () => undefined,
        ),
      );
    };
    assert.equal(await allowed('risk'), true);
    assert.equal(await allowed('report.advanced'), false);
    await billing.Subscription.where({ companyId }).updateAndCount({
      status: 'SUSPENDED',
    });
    assert.equal(await allowed('risk'), false);
    await billing.Subscription.where({ companyId }).updateAndCount({
      status: 'ACTIVE',
    });
    await assert.rejects(api.platformView(user, 'subscriptions'), {
      status: 403,
    });
    const platform = db.orm.platform;
    const pr = await platform.PlatformRole.create({
      name: 'Test',
      code: randomUUID(),
    });
    const perm = await iam.Permission.where({
      code: 'billing.subscription.manage',
    }).first();
    await platform.PlatformRolePermission.create({
      roleId: pr.id,
      permissionId: perm.id,
    });
    await platform.PlatformRoleAssignment.create({
      userId: user.sub,
      roleId: pr.id,
    });
    assert.equal(
      (await api.platformView(user, 'subscriptions')).find(
        (s) => s.companyId === companyId,
      ).used,
      1,
    );
    await assert.rejects(api.platformView(user, 'invoices'), { status: 403 });
    for (const code of [
      'billing.invoice.read',
      'billing.tax.manage',
      'billing.invoice.issue',
      'billing.invoice.credit',
    ]) {
      const p = await iam.Permission.where({ code }).first();
      await platform.PlatformRolePermission.create({
        roleId: pr.id,
        permissionId: p.id,
      });
    }
    const party = {
      name: 'Test & associés',
      street: 'Rue <1>',
      city: 'Bruxelles',
      country: 'BE',
      postal: '1000',
      vat: 'BE0123456749',
      email: 'test@example.test',
      reference: 'ABC',
    };
    const issuer = await billing.BillingIssuer.where({
      id: 'platform',
    }).first();
    if (!issuer)
      await api.saveIssuer(user, {
        party: { ...party, name: 'Émetteur', vat: 'BE' + '00000001' + '96' },
        paymentDays: 30,
        revision: 0,
      });
    await api.saveBuyer(user, { party, revision: 0, requestId: randomUUID() });
    const oldQuote = await api.change(user, 'quote', order);
    const act = (action, body) =>
      api.fiscalAction(user, companyId, action, {
        requestId: randomUUID(),
        ...body,
      });
    await act('tax', { revision: 1, taxMode: 'S', rateBps: 2100 });
    await assert.rejects(
      api.change(user, 'accept', {
        ...order,
        requestId: randomUUID(),
        preview: JSON.stringify(oldQuote),
      }),
      { status: 409 },
    );
    assert.equal((await api.change(user, 'quote', order)).tax.grossCents, 1815);
    const invoiceId = state.invoices[0].id;
    const issue = () =>
      act('issue', {
        invoiceId,
        revision: 2,
        issuerRevision: issuer?.revision ?? 1,
      });
    const attempts = await Promise.allSettled([issue(), issue()]);
    assert.equal(
      attempts.filter((a) => a.status === 'fulfilled').length,
      1,
      JSON.stringify(attempts),
    );
    const [doc] = (await view()).documents;
    assert.equal(doc.taxCents, 315);
    const xml = (await api.companyDocument(user, doc.number)).xml;
    assert.match(xml, /Test &amp; associés/);
    assert.match(xml, /18\.15/);
    await assert.rejects(
      api.companyDocument(
        { companyAccess: { companyId: randomUUID() } },
        doc.number,
      ),
      { status: 404 },
    );
    const payBody = {
      requestId: randomUUID(),
      expectedCents: 1815,
      scenario: 'SUCCESS',
    };
    await assert.rejects(api.refund(user, companyId, invoiceId, payBody), {
      status: 403,
    });
    for (const code of ['billing.payment.manage', 'billing.payment.refund']) {
      const p = await iam.Permission.where({ code }).first();
      await platform.PlatformRolePermission.create({
        roleId: pr.id,
        permissionId: p.id,
      });
    }
    const grace = (graceDays) =>
      api.grace(user, companyId, { requestId: randomUUID(), graceDays });
    const pay = (body) => api.pay(user, invoiceId, body);
    assert.equal(
      (await api.platformView(user, 'invoices')).payments.mode,
      'LOCAL',
    );
    await assert.rejects(pay({ ...payBody, expectedCents: 1 }), {
      status: 409,
    });
    await assert.rejects(api.pay(user, randomUUID(), payBody), { status: 404 });
    const decline = await pay({
      ...payBody,
      requestId: randomUUID(),
      scenario: 'DECLINE',
    });
    assert.equal(decline.status, 'FAILED');
    assert.equal((await view()).subscription.status, 'ACTIVE');
    const docRow = billing.FiscalDocument.where({ number: doc.number });
    await docRow.updateAndCount({ dueAt: new Date(Date.now() - 2 * 86400000) });
    await grace(7);
    assert.equal((await view()).subscription.status, 'PAST_DUE');
    assert.equal(await allowed('risk'), true);
    await grace(0);
    assert.equal((await view()).subscription.status, 'SUSPENDED');
    assert.equal(await allowed('risk'), false);
    const paid = await Promise.allSettled([
      pay(payBody),
      pay({ ...payBody, requestId: randomUUID() }),
    ]);
    assert.equal(
      paid.filter((p) => p.status === 'fulfilled').length,
      1,
      JSON.stringify(paid),
    );
    assert.equal((await view()).subscription.status, 'ACTIVE');
    assert.equal(await allowed('risk'), true);
    const successful = await billing.PaymentAttempt.where({
      companyId,
      status: 'SUCCEEDED',
    }).first();
    const paymentEvent = await billing.BillingEvent.where({
      id: successful.eventId,
    }).first();
    assert.equal(
      (await pay({ ...payBody, requestId: paymentEvent.requestId })).status,
      'SUCCEEDED',
    );
    assert.equal((await view()).payments.attempts.length, 2);
    await docRow.updateAndCount({ dueAt: doc.dueAt });
    await assert.rejects(
      api.refund(user, companyId, invoiceId, {
        ...payBody,
        requestId: randomUUID(),
        amountCents: 10,
      }),
      { status: 409 },
    );
    const correction = {
      invoiceId,
      reason: 'Rectification',
      netCents: 500,
      expectedBalance: 1500,
      requestId: randomUUID(),
    };
    const credit = await act('credit', correction);
    assert.equal((await act('credit', correction)).number, credit.number);
    assert.equal(credit.grossCents, 605);
    const refund = (amountCents, expectedCents) =>
      api.refund(user, companyId, invoiceId, {
        amountCents,
        expectedCents,
        scenario: 'SUCCESS',
        requestId: randomUUID(),
      });
    await assert.rejects(refund(606, 605), { status: 400 });
    assert.equal((await refund(305, 605)).status, 'SUCCEEDED');
    await assert.rejects(refund(305, 605), { status: 409 });
    assert.equal((await refund(300, 300)).status, 'SUCCEEDED');
    assert.equal((await view()).payments.attempts.length, 4);
    await assert.rejects(
      act('credit', { ...correction, requestId: randomUUID() }),
      { status: 409 },
    );
    await assert.rejects(
      act('credit', {
        invoiceId,
        reason: 'Excès',
        netCents: 1001,
        expectedBalance: 1000,
      }),
      { status: 409 },
    );
    const correctionXml = (await api.platformDocument(user, credit.number)).xml;
    assert.ok(correctionXml.includes(doc.number));
    assert.match(correctionXml, /CreditNoteTypeCode>381/);
    for (const example of [xml, correctionXml]) {
      const kind = example === xml ? 'Invoice' : 'CreditNote';
      const schema = process.env.UBL_XSD_DIR;
      const args = schema
        ? ['--nonet', '--schema', schema + '/maindoc/UBL-' + kind + '-2.1.xsd']
        : [];
      require('node:child_process').execFileSync(
        'xmllint',
        [...args, '--noout', '-'],
        {
          input: example,
        },
      );
    }
    order.requestId = randomUUID();
    order.preview = JSON.stringify(await api.change(user, 'quote', order));
    await api.change(user, 'accept', order);
    await billing.Subscription.where({ companyId }).updateAndCount({
      starts: new Date(Date.now() - 86400000),
      ends: new Date(Date.now() - 1000),
    });
    const worker = new BillingRenewal({ db });
    await Promise.all([worker.renew(companyId), worker.renew(companyId)]);
    assert.equal((await view()).invoices.length, 2);
    assert.equal((await view()).documents.length, 3);
    if (process.env.BILLING_BROWSER === '1') {
      const renewed = (await view()).documents.find(
        (d) => d.invoiceId !== invoiceId,
      );
      assert.ok(renewed);
      await t.test(
        'Chromium — connexion, droits, paiement, remboursement et déconnexion',
        async () => {
          await require('./billing-browser.cjs')(
            db,
            guard,
            user,
            managerRole.id,
            renewed,
          );
        },
      );
    }
    await api.saveBuyer(user, {
      party: { ...party, city: 'Liège' },
      revision: 2,
      requestId: randomUUID(),
    });
    assert.equal((await view()).profile.approvedAt, null);
    assert.equal((await api.companyDocument(user, doc.number)).xml, xml);
    user.companyAccess.permissions.push(
      'license.exempt',
      'license.delegate',
      'role.assign',
      'license.request',
      'license.allocate',
    );
    const change = (command, params = {}, actor = user) =>
      api.change(actor, command, { requestId: randomUUID(), ...params });
    const membershipId = licensed.id;
    await change('revoke', { membershipId });
    const guest = { membershipId, category: 'GUEST', days: 2, reason: 'Audit' };
    await assert.rejects(change('assign', guest), { status: 409 });
    await api.policy(user, companyId, {
      requestId: randomUUID(),
      guestLimit: 1,
      exemptLimit: 1,
      maxFreeDays: 3,
      reason: 'Accord',
    });
    await assert.rejects(change('assign', { ...guest, days: 4 }), {
      status: 400,
    });
    await assert.rejects(change('assign', { ...guest, reason: ' ' }), {
      status: 400,
    });
    await change('assign', guest);
    assert.equal((await view()).used, 0);
    assert.equal((await view()).policy.guests, 1);
    const tomorrow = new Date(Date.now() + 30 * 3600000);
    await Promise.all([deadlines(db, tomorrow), deadlines(db, tomorrow)]);
    assert.equal((await notices('Accès invité')).length, 1);
    assert.ok(
      (await inbox.list({ sub: licensed.userId })).some((n) =>
        n.message.startsWith('Votre accès en lecture seule expire le'),
      ),
    );

    assert.equal(await allowed('risk'), true);
    assert.equal(await allowed('risk', 'risk.update'), false);
    assert.equal(await allowed('risk', 'subscription.read'), false);
    await change('convert', { membershipId });
    assert.equal((await view()).used, 1);
    assert.equal(await allowed('risk', 'risk.update'), true);
    await change('revoke', { membershipId });
    await change('assign', { ...guest, category: 'EXEMPT' });
    await billing.License.where({ membershipId }).updateAndCount({
      assignedAt: new Date(Date.now() - 10000),
      expiresAt: new Date(Date.now() - 5000),
    });
    assert.equal(await allowed('risk'), false);
    await deadlines(db);
    assert.equal((await notices('a expiré le')).length, 1);
    assert.equal((await view()).policy.exempt, 0);
    await change('revoke', { membershipId });
    const type = await organization.StructureType.create({
      companyId,
      name: 'Site',
      code: 'SITE',
    });
    const site = async (code, parentId = null) =>
      organization.Structure.create({
        companyId,
        code,
        name: code,
        typeId: type.id,
        parentId,
      });
    const root = await site('root'),
      child = await site('child', root.id),
      other = await site('other');
    const workerRow = await db.orm.hr.Worker.create({
      companyId,
      membershipId: members[0].id,
      firstName: 'A',
      lastName: 'B',
    });
    const job = await db.orm.hr.Job.create({ companyId, name: 'job' });
    for (const structureId of [root.id, child.id])
      await db.orm.hr.Assignment.create({
        companyId,
        structureId,
        workerId: workerRow.id,
        jobId: job.id,
      });
    await change('quota', { targetId: root.id, seats: 1 });
    await assert.rejects(change('quota', { targetId: other.id, seats: 1 }), {
      status: 409,
    });
    const grant = await change('delegate', {
      targetId: root.id,
      membershipId,
      subtree: true,
      distribute: true,
    });
    const local = async (structureId) => {
      class Resource {}
      CompanyAccess({ permissions: ['license.read'] })(Resource);
      const actor = { sub: licensed.userId };
      return (await guard.canActivate(
        new ExecutionContextHost(
          [{ params: { companyId, structureId }, user: actor }],
          Resource,
          () => undefined,
        ),
      ))
        ? actor
        : null;
    };
    assert.equal((await api.scopes({ sub: licensed.userId })).length, 2);
    assert.equal(await local(other.id), null);
    const manager = await local(root.id);
    await change('quota', { targetId: child.id, seats: 1 }, manager);
    const branch = await local(child.id);
    assert.equal((await api.overview(branch)).members.length, 1);
    assert.equal((await api.overview(branch)).subscription, null);
    await assert.rejects(change('accept', {}, branch), { status: 403 });
    await assert.rejects(change('assign', { membershipId }, branch), {
      status: 403,
    });
    const target = { membershipId: members[0].id };
    await assert.rejects(change('assign', target, manager), { status: 409 });
    await change('assign', target, branch);
    assert.equal((await view()).used, 1);
    await assert.rejects(change('revoke', target, manager), { status: 403 });
    process.env.BILLING_EMAIL_ENABLED = 'true';
    await change('request', { seats: 2 }, branch);
    const [request] = await notices('child demande 2');
    assert.ok(request && !request.readAt);
    await assert.rejects(inbox.read({ sub: licensed.userId }, request.id), {
      status: 404,
    });
    const sent = [];
    const alerts = new BillingAlerts(
      { db },
      { sendBillingNotification: async (...args) => sent.push(args) },
    );
    await Promise.all([alerts.dispatch(), alerts.dispatch()]);
    assert.equal(sent.filter((args) => args[3] === request.id).length, 1);
    delete process.env.BILLING_EMAIL_ENABLED;
    await inbox.read(user, request.id);
    assert.ok((await notices('child demande 2'))[0].readAt);
    await iam.RoleAssignment.where({ id: centralGrant.id }).updateAndCount({
      active: false,
    });
    assert.equal((await notices('child demande 2')).length, 0);
    await change('revoke', target, branch);
    await change('undelegate', {
      assignmentId: JSON.parse(grant.detail).assignmentId,
    });
    assert.equal(await local(child.id), null);
  } finally {
    await db.close();
  }
});
