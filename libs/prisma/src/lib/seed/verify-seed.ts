import sharp from 'sharp';
import { compare } from 'bcrypt';
import { platformPermissions } from './factories/entreprise-mgt-catalog';
import { strict as assert } from 'node:assert';
import type { SeedNamespaces } from './seed-orm';
import { createPrisma8Client } from '../prisma8-client';

const connectionString =
  process.env['DATABASE_URL'] ||
  'postgresql://postgres:password@localhost:5432/postgres';

async function verifySeed() {
  console.log('🔍 Vérification des données du seed...\n');

  const db = await createPrisma8Client(connectionString);
  const orm = db.orm.public;

  try {
    const { total: orgCount } = await orm.Organization.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: userCount } = await orm.User.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: profileCount } = await orm.Profile.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: postCount } = await orm.Post.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: commentCount } = await orm.Comment.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: todoCount } = await orm.Todo.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: taskCount } = await orm.Task.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: userTodoLinkCount } = await orm.UserTodoLink.aggregate(
      (a) => ({ total: a.count() }),
    );
    const { total: userTaskLinkCount } = await orm.UserTaskLink.aggregate(
      (a) => ({ total: a.count() }),
    );
    const { total: storyCount } = await orm.Story.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: imageCount } = await orm.Image.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: categoryCount } = await orm.Category.aggregate((a) => ({
      total: a.count(),
    }));
    const { total: followerCount } = await orm.UserFollowerLink.aggregate(
      (a) => ({ total: a.count() }),
    );
    const { total: likeCount } = await orm.UserPostLikeLink.aggregate((a) => ({
      total: a.count(),
    }));

    console.log('📊 Statistiques de la base de données:\n');
    console.log(`  ✓ Organizations: ${orgCount}`);
    console.log(`  ✓ Users: ${userCount}`);
    console.log(`  ✓ Profiles: ${profileCount}`);
    console.log(`  ✓ Posts: ${postCount}`);
    console.log(`  ✓ Comments: ${commentCount}`);
    console.log(`  ✓ Todos: ${todoCount}`);
    console.log(`  ✓ Tasks: ${taskCount}`);
    console.log(`  ✓ UserTodoLinks: ${userTodoLinkCount}`);
    console.log(`  ✓ UserTaskLinks: ${userTaskLinkCount}`);
    console.log(`  ✓ Stories: ${storyCount}`);
    console.log(`  ✓ Images: ${imageCount}`);
    console.log(`  ✓ Categories: ${categoryCount}`);
    console.log(`  ✓ Followers: ${followerCount}`);
    console.log(`  ✓ Post Likes: ${likeCount}`);

    // Check if users have profiles
    const { total: usersWithProfiles } = await orm.User.where((row) =>
      row.Profiles.some(),
    ).aggregate((a) => ({ total: a.count() }));
    console.log(`\n  ✓ Users with profiles: ${usersWithProfiles}/${userCount}`);

    // Check if posts have comments
    const { total: postsWithComments } = await orm.Post.where((row) =>
      row.Comments.some(),
    ).aggregate((a) => ({ total: a.count() }));
    console.log(`  ✓ Posts with comments: ${postsWithComments}/${postCount}`);

    // Check if todos have UserTodoLink
    const { total: todosWithLinks } = await orm.Todo.where((row) =>
      row.Users.some(),
    ).aggregate((a) => ({ total: a.count() }));
    console.log(`  ✓ Todos with UserTodoLinks: ${todosWithLinks}/${todoCount}`);

    // Check if tasks have UserTaskLink
    const { total: tasksWithLinks } = await orm.Task.where((row) =>
      row.Users.some(),
    ).aggregate((a) => ({ total: a.count() }));
    console.log(`  ✓ Tasks with UserTaskLinks: ${tasksWithLinks}/${taskCount}`);

    await verifyEntrepriseMgtDemo(db.orm);

    console.log('✅ Vérification complète!\n');
  } finally {
    await db.close();
  }
}

verifySeed().catch((error: unknown) => {
  console.error('❌ Erreur lors de la vérification:', error);
  process.exitCode = 1;
});

async function verifyEntrepriseMgtDemo(orm: SeedNamespaces) {
  const { organization, iam, hr, safety, equipment, platform, audit } = orm;
  const companies = await organization.Company.where((c) =>
    c.code.like('DEMO-%'),
  ).all();
  assert.ok(
    companies.length >= 2,
    'Les entreprises de démonstration sont absentes ou incomplètes',
  );
  for (const { id: companyId, code } of companies) {
    const brand = await organization.CompanyBranding.where({
      companyId,
    }).firstOrThrow();
    assert.ok(
      brand.logo && brand.logo.startsWith('data:image/webp;base64,'),
      code,
    );
    const image = await sharp(
      Buffer.from(brand.logo.split(',')[1], 'base64'),
    ).metadata();
    assert.equal(image.format, 'webp', code);
    assert.ok(image.width <= 512 && image.height <= 256, code);
    const theme = brand.theme;
    assert.ok(
      theme && typeof theme === 'object' && 'light' in theme && 'dark' in theme,
      code,
    );
    for (const palette of [theme['light'], theme['dark']]) {
      assert.ok(
        palette && typeof palette === 'object' && 'primary' in palette,
        code,
      );
      assert.match(String(palette['primary']), /^#[a-f0-9]{6}$/i, code);
    }
  }
  console.log('  ✓ Logos et thèmes des entreprises :', companies.length);
  const admin = await orm.public.User.where({
    email: 'admin@example.test',
  }).firstOrThrow();
  const secret = await orm.public.UserSecret.where({
    userId: admin.email,
  }).firstOrThrow();
  assert.ok(
    secret.pwdHash && (await compare('DemoAdmin!2026', secret.pwdHash)),
  );
  assert.equal(await iam.Membership.where({ userId: admin.id }).first(), null);
  const role = await platform.PlatformRole.where({
    code: 'DEMO_ADMIN',
    active: true,
  }).firstOrThrow();
  await platform.PlatformRoleAssignment.where({
    userId: admin.id,
    roleId: role.id,
    active: true,
    revokedAt: null,
  }).firstOrThrow();
  const links = await platform.PlatformRolePermission.where({
    roleId: role.id,
  }).all();
  const actions = await iam.Permission.where({ context: 'PLATFORM' }).all();
  assert.deepEqual(
    new Set(
      actions
        .filter((p) => links.some((l) => l.permissionId === p.id))
        .map((p) => p.code),
    ),
    new Set(platformPermissions),
  );
  await orm.billing.BillingIssuer.where({ id: 'platform' }).firstOrThrow();
  const outcomes = new Set<string>();
  const superAdmin = await platform.PlatformRole.where({
    code: 'SUPER_ADMIN',
  }).firstOrThrow();
  const externalCompanies = new Map<string, Set<string>>();
  for (const { id: companyId, code } of companies) {
    const where = { companyId };
    const structures = await organization.Structure.where(where).all();
    const liege = structures.find((s) => s.code === 'LIE');
    assert.ok(
      liege &&
        structures.some((s) => s.code === 'VER' && s.parentId === liege.id),
      code + ' : sous-siège de Verviers manquant',
    );
    const members = await iam.Membership.where(where).all();
    const { billing } = orm;
    const contact = await platform.CustomerContact.where(where).firstOrThrow();
    await platform.CustomerInteraction.where({
      ...where,
      contactId: contact.id,
      actorId: admin.id,
    }).firstOrThrow();
    const sub = await billing.Subscription.where(where).firstOrThrow();
    assert.ok(
      sub.starts <= new Date() && sub.ends > new Date(),
      code + ' : abonnement hors période',
    );
    const licenses = await billing.License.where({
      ...where,
      revokedAt: null,
    }).all();
    assert.deepEqual(
      new Set(licenses.map((l) => l.membershipId)),
      new Set(members.map((m) => m.id)),
    );
    const quota = await billing.SeatQuota.where({
      ...where,
      structureId: liege.id,
    }).firstOrThrow();
    assert.ok(licenses.length + quota.seats <= sub.seats);
    await billing.BillingProfile.where({
      ...where,
      approvedBy: admin.id,
    }).firstOrThrow();
    const invoice = await billing.Invoice.where(where).first();
    if (sub.status === 'TRIAL') {
      assert.equal(invoice, null);
      outcomes.add('TRIAL');
    } else {
      assert.equal(sub.status, 'ACTIVE');
      assert.ok(invoice);
      const price = await billing.Price.where({
        id: sub.priceId,
      }).firstOrThrow();
      assert.equal(invoice.totalCents, price.cents * sub.seats);
      const match = { ...where, invoiceId: invoice.id };
      const doc = await billing.FiscalDocument.where(match).firstOrThrow();
      assert.equal(doc.netCents, invoice.totalCents);
      assert.equal(doc.taxCents, Math.round(doc.netCents * 0.21));
      const payment = await billing.PaymentAttempt.where({
        ...match,
        provider: 'LOCAL',
        kind: 'PAY',
      }).firstOrThrow();
      assert.equal(payment.amountCents, doc.grossCents);
      outcomes.add(payment.status);
    }
    const grants = await iam.RoleAssignment.where(where).all();
    for (const scope of ['COMPANY', 'STRUCTURE', 'SUBTREE', 'SELF']) {
      assert.ok(
        grants.some((g) => g.scope === scope && g.active && !g.revokedAt),
        code + ' : périmètre absent ' + scope,
      );
    }
    const companyRole = await iam.Role.where({
      ...where,
      code: 'COMPANY_ADMIN',
      active: true,
    }).firstOrThrow();
    const client = grants.find(
      (g) =>
        g.scope === 'COMPANY' &&
        g.roleId === companyRole.id &&
        g.active &&
        !g.revokedAt,
    );
    assert.ok(client);
    const member = members.find((m) => m.id === client.membershipId);
    assert.ok(member);
    const user = await orm.public.User.where({
      id: member.userId,
    }).firstOrThrow();
    const credentials = await orm.public.UserSecret.where({
      userId: user.email,
    }).firstOrThrow();
    assert.ok(
      credentials.pwdHash &&
        user.passWordFaker &&
        (await compare(user.passWordFaker, credentials.pwdHash)),
    );
    assert.equal(
      await platform.PlatformRoleAssignment.where({ userId: user.id }).first(),
      null,
    );
    await billing.BillingNotification.where({
      ...where,
      membershipId: client.membershipId,
      readAt: null,
    }).firstOrThrow();
    const workers = await hr.Worker.where(where).all();
    for (const member of members) {
      assert.ok(
        grants.some((g) => g.membershipId === member.id),
        code + ' : membre sans rôle',
      );
      if (member.kind === 'EXTERNAL') {
        const ids = externalCompanies.get(member.userId) ?? new Set<string>();
        ids.add(companyId);
        externalCompanies.set(member.userId, ids);
      } else {
        assert.ok(
          workers.some((w) => w.membershipId === member.id),
          code + ' : travailleur interne absent',
        );
      }
    }
    const allocations = await equipment.Allocation.where(where).all();
    assert.ok(
      workers.some(
        (w) => !w.membershipId && allocations.some((a) => a.workerId === w.id),
      ),
      code + ' : dotation sans compte absente',
    );
    const risks = await safety.Risk.where(where).all();
    const namur = structures.find((s) => s.code === 'NAM');
    assert.ok(
      namur && risks.some((r) => r.structureId === namur.id),
      code + ' : risque témoin de Namur absent',
    );
    const session = await platform.SupportSession.where({
      ...where,
      ticket: 'DEMO-001',
    }).firstOrThrow();
    assert.equal(session.state, 'CLOSED');
    assert.equal(session.mode, 'READ_ONLY');
    assert.ok(
      session.endedAt &&
        session.startedAt &&
        session.endedAt < session.expiresAt,
    );
    assert.ok(
      members.some(
        (m) => m.userId === session.approverId && m.status === 'ACTIVE',
      ),
    );
    assert.equal(
      await iam.Membership.where({ userId: session.operatorId }).first(),
      null,
    );
    await platform.PlatformRoleAssignment.where({
      userId: session.operatorId,
      roleId: superAdmin.id,
    }).firstOrThrow();
    const link = { companyId, sessionId: session.id };
    const permissions = await platform.SupportSessionPermission.where({
      ...link,
      granted: true,
    }).all();
    const read = await iam.Permission.where({
      code: 'risk.read',
      context: 'COMPANY',
    }).firstOrThrow();
    assert.deepEqual(
      permissions.map((p) => p.permissionId),
      [read.id],
    );
    const events = await audit.AuditLog.where(link).all();
    const access = await audit.AccessLog.where({
      ...link,
      action: 'risk.read',
      success: true,
    }).firstOrThrow();
    assert.ok(
      risks.some((r) => r.id === access.resource && r.structureId !== namur.id),
      code + ' : risque consulté absent',
    );
    assert.ok(
      events.some(
        (e) =>
          e.action === 'support.approve' && e.actorId === session.approverId,
      ),
    );
    assert.ok(
      events.some(
        (e) => e.action === 'support.close' && e.actorId === session.operatorId,
      ),
    );
    console.log(code, {
      client: user.email,
      abonnement: sub.status,
      licences: licenses.length,
      structures: structures.length,
      membres: members.length,
      attributions: grants.length,
      travailleurs: workers.length,
      risques: risks.length,
      dotations: allocations.length,
      audit: events.length,
    });
  }
  assert.ok(outcomes.has('SUCCEEDED') && outcomes.has('FAILED'));
  if (companies.length === 3) assert.ok(outcomes.has('TRIAL'));
  assert.ok(
    [...externalCompanies.values()].some((ids) => ids.size > 1),
    'Conseiller externe multi-entreprises absent',
  );
}
