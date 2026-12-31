import { randomUUID } from 'node:crypto';
import type { SeedNamespaces } from '../seed-orm';
import type { AccessScope } from '../../contract-enums';
import type { createWorkplace } from './entreprise-mgt-workplace';

const rights = {
  COMPANY_ADMIN: [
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
    'hazard.report',
    'report.export',
  ],
  SITE_MANAGER: [
    'risk.read',
    'risk.create',
    'risk.update',
    'hazard.report',
    'equipment.manage',
    'allocation.manage',
  ],
  PREVENTION_ADVISOR: [
    'risk.read',
    'risk.create',
    'risk.update',
    'risk.validate',
    'hazard.report',
    'equipment.manage',
    'allocation.manage',
    'report.export',
  ],
  AUDITOR: ['risk.read', 'audit.read', 'report.export'],
  WORKER: ['risk.read', 'hazard.report'],
};
type Profile = keyof typeof rights;
type Workplace = Awaited<ReturnType<typeof createWorkplace>>;

export async function createCompanyAccess(
  orm: SeedNamespaces,
  workplace: Workplace,
  operatorId: string,
  externalId: string,
  validFrom: Date,
) {
  const { iam, hr } = orm;
  const { companyId } = workplace.assignment;
  const users = await orm.public.User.where((user) =>
    user.Orgs.some((org) => org.id.eq(companyId)),
  )
    .orderBy((user) => user.numSeq.asc())
    .all();
  const members = users.filter((user) => user.id !== externalId);
  if (!members.length)
    throw new Error(
      'Un administrateur interne est requis pour chaque entreprise de test',
    );
  const adminId = members[0].id;
  const templates = await iam.RoleTemplate.all();
  const permissions = await iam.Permission.where({ context: 'COMPANY' }).all();
  const roles = new Map<Profile, string>();
  for (const code of Object.keys(rights) as Profile[]) {
    const template = templates.find((t) => t.code === code);
    if (!template) throw new Error('Modèle de rôle absent : ' + code);
    const role = await iam.Role.create({
      companyId,
      templateId: template.id,
      code,
      name: template.name,
      level: template.level,
    });
    roles.set(code, role.id);
    await iam.RolePermission.createAndCount(
      rights[code].map((action) => {
        const permission = permissions.find((p) => p.code === action);
        if (!permission) throw new Error('Permission absente : ' + action);
        return { companyId, roleId: role.id, permissionId: permission.id };
      }),
    );
  }

  const employees = members.map((user, index) => ({
    companyId,
    id: randomUUID(),
    userId: user.id,
    employeeNumber: 'EMP-' + String(index + 1).padStart(3, '0'),
    kind: 'INTERNAL' as const,
    status: 'ACTIVE' as const,
    validFrom,
  }));
  const advisorId = randomUUID();
  await iam.Membership.createAndCount([
    ...employees,
    {
      companyId,
      id: advisorId,
      userId: externalId,
      kind: 'EXTERNAL',
      status: 'ACTIVE',
      validFrom,
    },
  ]);

  const workers = members.map((user, i) => ({
    companyId,
    id: randomUUID(),
    membershipId: employees[i].id,
    firstName: user.firstName ?? 'Agent',
    lastName: user.lastName ?? employees[i].employeeNumber,
  }));
  await hr.Worker.createAndCount(workers);
  await hr.Assignment.createAndCount(
    workers.map((worker) => ({ ...workplace.assignment, workerId: worker.id })),
  );

  function grant(
    membershipId: string,
    profile: Profile,
    scope: AccessScope,
    structureId?: string,
  ) {
    const roleId = roles.get(profile);
    if (!roleId) throw new Error('Rôle absent : ' + profile);
    return {
      companyId,
      membershipId,
      roleId,
      scope,
      structureId,
      validFrom,
      grantedById: membershipId === employees[0].id ? operatorId : adminId,
    };
  }
  await iam.RoleAssignment.createAndCount([
    grant(employees[0].id, 'COMPANY_ADMIN', 'COMPANY'),
    grant(
      (employees[1] ?? employees[0]).id,
      'SITE_MANAGER',
      'SUBTREE',
      workplace.liegeId,
    ),
    grant(advisorId, 'PREVENTION_ADVISOR', 'SUBTREE', workplace.verviersId),
    grant(advisorId, 'AUDITOR', 'STRUCTURE', workplace.namurId),
    ...employees.map((employee) => grant(employee.id, 'WORKER', 'SELF')),
  ]);
  return { adminId, memberCount: employees.length + 1 };
}
