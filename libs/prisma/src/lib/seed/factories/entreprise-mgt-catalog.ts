import type { SeedNamespaces } from '../seed-orm';
import { RoleLevel } from '../../contract-enums';

const platformRoles = [
  { code: 'CRM_ADMIN', name: 'Gestion des entreprises et clients' },
  { code: 'SUPER_ADMIN', name: 'Super administrateur' },
  { code: 'PLATFORM_ADMIN', name: 'Administrateur technique' },
  { code: 'SUPPORT', name: 'Support technique' },
  { code: 'BILLING_ADMIN', name: 'Gestionnaire commercial' },
  { code: 'PLATFORM_AUDITOR', name: 'Auditeur plateforme' },
  { code: 'REFERENCE_ADMIN', name: 'Administrateur des référentiels' },
];

export const platformPermissions = [
  'crm.manage',
  'billing.catalog.read',
  'billing.catalog.publish',
  'billing.subscription.manage',
  'billing.invoice.read',
  'billing.payment.refund',
  'billing.payment.manage',
  'billing.tax.manage',
  'billing.invoice.issue',
  'billing.invoice.credit',
];

const templates = [
  {
    code: 'BILLING_MANAGER',
    name: 'Responsable facturation',
    level: RoleLevel.COMPANY,
  },
  {
    code: 'COMPANY_ADMIN',
    name: 'Administrateur entreprise',
    level: RoleLevel.COMPANY,
  },
  { code: 'DIRECTOR', name: 'Direction', level: RoleLevel.COMPANY },
  {
    code: 'PREVENTION_ADVISOR',
    name: 'Conseiller en prévention',
    level: RoleLevel.COMPANY,
  },
  {
    code: 'SITE_MANAGER',
    name: 'Responsable de siège',
    level: RoleLevel.STRUCTURE,
  },
  {
    code: 'DEPARTMENT_MANAGER',
    name: 'Responsable de département',
    level: RoleLevel.STRUCTURE,
  },
  {
    code: 'TEAM_LEADER',
    name: 'Responsable d’équipe',
    level: RoleLevel.STRUCTURE,
  },
  { code: 'WORKER', name: 'Travailleur', level: RoleLevel.STRUCTURE },
  { code: 'AUDITOR', name: 'Auditeur', level: RoleLevel.COMPANY },
  { code: 'VIEWER', name: 'Lecteur', level: RoleLevel.COMPANY },
];

const permissions = [
  'subscription.read',
  'subscription.accept',
  'subscription.change',
  'license.read',
  'license.delegate',
  'license.allocate',
  'license.request',
  'license.exempt',
  'license.assign',
  'license.revoke',
  'invoice.read',
  'invoice.pay',
  'invoice.profile',
  'company.read',
  'company.update',
  'structure.create',
  'structure.update',
  'member.invite',
  'member.disable',
  'role.assign',
  'role.manage',
  'risk.read',
  'risk.create',
  'risk.update',
  'risk.delete',
  'risk.validate',
  'hazard.report',
  'equipment.manage',
  'allocation.manage',
  'report.export',
  'audit.read',
].map((code) => ({ code, context: 'COMPANY' as const }));

function missing<T extends { code: string }>(
  catalog: T[],
  existing: { code: string }[],
) {
  const known = new Set(existing.map((row) => row.code));
  return catalog.filter((row) => !known.has(row.code));
}

export async function seedEntrepriseMgtCatalog(orm: SeedNamespaces) {
  const roles = missing(platformRoles, await orm.platform.PlatformRole.all());
  const models = missing(templates, await orm.iam.RoleTemplate.all());
  const actions = missing(
    [
      ...permissions,
      ...platformPermissions.map((code) => ({
        code,
        context: 'PLATFORM' as const,
      })),
    ],
    await orm.iam.Permission.all(),
  );
  const existing = await orm.billing.Price.all();
  const base = 'organization,iam,audit,risk,worker,equipment,report';
  const pro = base + ',action,report.advanced,role.custom,workflow';
  const plans = [
    {
      plan: 'ESSENTIAL',
      name: 'Essentiel',
      features: base,
      MONTH: 1500,
      YEAR: 14400,
    },
    {
      plan: 'PROFESSIONAL',
      name: 'Professionnel',
      features: pro,
      MONTH: 2900,
      YEAR: 27840,
    },
    {
      plan: 'ENTERPRISE',
      name: 'Entreprise',
      features: pro + ',report.consolidated,api',
      MONTH: 4900,
      YEAR: 47040,
    },
  ];
  for (const offer of plans) {
    const { plan, name, features } = offer;
    for (const cycle of ['MONTH', 'YEAR'] as const) {
      if (!existing.some((p) => p.plan === plan && p.cycle === cycle))
        await orm.billing.Price.create({
          plan,
          name,
          features,
          cycle,
          cents: offer[cycle],
        });
    }
  }
  if (roles.length) await orm.platform.PlatformRole.createAndCount(roles);
  if (models.length) await orm.iam.RoleTemplate.createAndCount(models);
  if (actions.length) await orm.iam.Permission.createAndCount(actions);
}
