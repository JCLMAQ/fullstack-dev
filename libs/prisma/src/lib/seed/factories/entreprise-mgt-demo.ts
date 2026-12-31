import { seedCompanyBranding } from './entreprise-mgt-branding';
import { createDemoAdmin, createCustomer } from './entreprise-mgt-customer';
import type { SeedNamespaces } from '../seed-orm';
import { seedEntrepriseMgtCatalog } from './entreprise-mgt-catalog';
import { createWorkplace } from './entreprise-mgt-workplace';
import { createCompanyAccess } from './entreprise-mgt-access';

async function createSupportHistory(
  orm: SeedNamespaces,
  companyId: string,
  operatorId: string,
  approverId: string,
  riskId: string,
  structureId: string,
) {
  const { platform, audit } = orm;
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000);
  await platform.SupportPolicy.create({
    companyId,
    notifyAddress: 'support@example.test',
  });
  const session = await platform.SupportSession.create({
    companyId,
    operatorId,
    approverId,
    scope: 'SUBTREE',
    structureId,
    reason: 'Vérification de l’affichage du registre des risques',
    ticket: 'DEMO-001',
    requestedMinutes: 30,
    mode: 'READ_ONLY',
    state: 'CLOSED',
    requestedAt: at(50),
    approvedAt: at(48),
    mfaVerifiedAt: at(47),
    startedAt: at(46),
    endedAt: at(39),
    expiresAt: at(16),
    ipAddress: '192.0.2.1',
    userAgent: 'Entreprise-Mgt Demo',
  });
  const link = { companyId, sessionId: session.id };
  const permission = await orm.iam.Permission.where({
    code: 'risk.read',
  }).firstOrThrow();
  await platform.SupportSessionPermission.create({
    ...link,
    permissionId: permission.id,
    granted: true,
  });
  const events = [
    { actorId: operatorId, action: 'support.request', occurredAt: at(50) },
    { actorId: approverId, action: 'support.approve', occurredAt: at(48) },
    { actorId: operatorId, action: 'support.start', occurredAt: at(46) },
    {
      actorId: operatorId,
      action: 'risk.read',
      resource: riskId,
      occurredAt: at(43),
    },
    { actorId: operatorId, action: 'support.close', occurredAt: at(39) },
  ];
  await audit.AuditLog.createAndCount(
    events.map((event) => ({ ...link, success: true, ...event })),
  );
  await audit.AccessLog.create({
    ...link,
    success: true,
    actorId: operatorId,
    action: 'risk.read',
    resource: riskId,
    occurredAt: at(43),
  });
}

export async function seedEntrepriseMgtDemo(
  orm: SeedNamespaces,
  orgs: readonly { id: string; name: string }[],
  externalId: string,
) {
  await seedEntrepriseMgtCatalog(orm);
  const { reference, platform } = orm;
  const country =
    (await reference.Country.where({ code: 'BE' }).first()) ??
    (await reference.Country.create({ code: 'BE', name: 'Belgique' }));
  if (!(await reference.Unit.where({ code: 'PCS' }).first()))
    await reference.Unit.create({ code: 'PCS', name: 'Pièce' });
  if (!(await reference.Nomenclature.where({ code: 'PPE' }).first()))
    await reference.Nomenclature.create({
      code: 'PPE',
      name: 'Équipements de protection individuelle',
    });

  // Synthetic operator without a password, legacy admin rights or company membership.
  const validFrom = new Date(Date.now() - 86400000);
  const operator = await orm.public.User.create({
    email: 'support-' + orgs[0].name.toLowerCase() + '@example.test',
    firstName: 'Camille',
    lastName: 'Support',
    createdAt: validFrom,
    isValidated: validFrom,
    Roles: ['USER'],
  });
  const superAdmin = await platform.PlatformRole.where({
    code: 'SUPER_ADMIN',
  }).firstOrThrow();
  await platform.PlatformRoleAssignment.create({
    userId: operator.id,
    roleId: superAdmin.id,
    validFrom,
  });
  const request =
    (await orm.iam.Permission.where({ code: 'support.request' }).first()) ??
    (await orm.iam.Permission.create({
      code: 'support.request',
      context: 'PLATFORM',
    }));
  const link = { roleId: superAdmin.id, permissionId: request.id };
  if (!(await platform.PlatformRolePermission.where(link).first()))
    await platform.PlatformRolePermission.create(link);

  const actorId = await createDemoAdmin(orm, validFrom);
  for (const [index, org] of orgs.entries()) {
    const company = await orm.organization.Company.create({
      id: org.id,
      code: 'DEMO-' + org.name.toUpperCase(),
      legalName: org.name + ' SRL',
      tradeName: org.name,
      legalForm: 'SRL',
      countryId: country.id,
      createdAt: validFrom,
    });
    await seedCompanyBranding(orm, company);
    const workplace = await createWorkplace(orm, org.id, country.id);
    const { adminId, memberCount } = await createCompanyAccess(
      orm,
      workplace,
      operator.id,
      externalId,
      validFrom,
    );
    await createCustomer(orm, {
      org,
      index,
      actorId,
      adminId,
      structureId: workplace.liegeId,
      starts: validFrom,
    });
    await createSupportHistory(
      orm,
      org.id,
      operator.id,
      adminId,
      workplace.riskId,
      workplace.verviersId,
    );
    console.log('Entreprise-Mgt', org.name, memberCount, 'membres');
  }
}
