import type { SeedNamespaces } from '../seed-orm';
import { RoleLevel } from '../../contract-enums';

const platformRoles = [
  { code: 'SUPER_ADMIN', name: 'Super administrateur' },
  { code: 'PLATFORM_ADMIN', name: 'Administrateur technique' },
  { code: 'SUPPORT', name: 'Support technique' },
  { code: 'BILLING_ADMIN', name: 'Gestionnaire commercial' },
  { code: 'PLATFORM_AUDITOR', name: 'Auditeur plateforme' },
  { code: 'REFERENCE_ADMIN', name: 'Administrateur des référentiels' },
];

const templates = [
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
  const actions = missing(permissions, await orm.iam.Permission.all());
  if (roles.length) await orm.platform.PlatformRole.createAndCount(roles);
  if (models.length) await orm.iam.RoleTemplate.createAndCount(models);
  if (actions.length) await orm.iam.Permission.createAndCount(actions);
}
