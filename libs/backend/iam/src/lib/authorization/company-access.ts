import { ActiveUserData, REQUEST_USER_KEY } from '@be/common';
import { PrismaClientService } from '@db/prisma-client';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

interface Requirements {
  feature?: string;
  roles?: string[];
  permissions?: string[];
}

const COMPANY_ACCESS = Symbol('companyAccess');

// The controller must use these same route parameters to identify the resource.
// Never promote company codes to global roles (in particular SUPERADMIN).
export const CompanyAccess = (requirements: Requirements = {}) =>
  SetMetadata(COMPANY_ACCESS, requirements);

@Injectable()
export class CompanyAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaClientService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<Requirements>(
      COMPANY_ACCESS,
      [context.getHandler(), context.getClass()],
    );
    if (!required) return true;
    if (context.getType() !== 'http') return false;
    const request = context.switchToHttp().getRequest();
    const user: ActiveUserData | undefined = request[REQUEST_USER_KEY];
    const { companyId, structureId = null, userId = null } = request.params;
    if (!user || !companyId) return false;

    const business: Record<string, string> = {
      risk: 'risk',
      hazard: 'risk',
      allocation: 'equipment',
      equipment: 'equipment',
      worker: 'worker',
      report: 'report',
      action: 'action',
      workflow: 'workflow',
    };
    const features = (required.permissions ?? [])
      .map((code) => business[code.split('.')[0]])
      .filter(Boolean);
    if (required.feature) features.push(required.feature);
    const db = this.prisma.db;
    // One PostgreSQL snapshot for membership, active ancestors, grants and permissions.
    // UNION stops recursion even if the structure hierarchy contains a cycle.
    const rows = await db.query(
      db.raw.sql`
      WITH RECURSIVE ancestors AS (
        SELECT id, "parentId" FROM organization."Structure"
        WHERE "companyId" = ${companyId} AND id = NULLIF(${structureId ?? ''}, '')
          AND active AND "archivedAt" IS NULL AND "validFrom" <= statement_timestamp()
          AND ("validUntil" IS NULL OR "validUntil" > statement_timestamp())
        UNION
        SELECT s.id, s."parentId" FROM organization."Structure" s
        JOIN ancestors a ON a."parentId" = s.id
        WHERE s."companyId" = ${companyId} AND s.active AND s."archivedAt" IS NULL
          AND s."validFrom" <= statement_timestamp() AND (s."validUntil" IS NULL OR s."validUntil" > statement_timestamp())
      )
      SELECT DISTINCT m.id AS membership, coalesce(r.code, '') AS role,
        coalesce(p.code, '') AS permission,
        coalesce(l.category,'') AS category,
        CASE WHEN l."membershipId" IS NOT NULL AND price.id IS NOT NULL AND
          (l.category='PAID' OR (l."expiresAt">statement_timestamp() AND
           ((l.category='GUEST' AND sub."guestLimit">0) OR (l.category='EXEMPT' AND sub."exemptLimit">0))))
          THEN price.features ELSE '' END AS features
      FROM iam."Membership" m
      JOIN organization."Company" c ON c.id = m."companyId" AND c.status = 'ACTIVE'
      LEFT JOIN billing."Subscription" sub ON sub."companyId" = m."companyId"
        AND sub.starts <= statement_timestamp() AND sub.ends > statement_timestamp()
        AND (sub.status IN ('ACTIVE','TRIAL') OR (sub.status='PAST_DUE' AND sub."graceUntil">statement_timestamp()))
      LEFT JOIN billing."Price" price ON price.id=sub."priceId"
      LEFT JOIN billing."License" l ON l."companyId"=m."companyId" AND l."membershipId"=m.id
        AND l."revokedAt" IS NULL AND l."assignedAt"<=statement_timestamp()
      LEFT JOIN iam."RoleAssignment" a ON a."membershipId" = m.id AND a."companyId" = m."companyId"
        AND a.active AND a."revokedAt" IS NULL AND a."validFrom" <= statement_timestamp()
        AND (a."validUntil" IS NULL OR a."validUntil" > statement_timestamp())
        AND (a.scope = 'COMPANY'
          OR (a.scope = 'STRUCTURE' AND a."structureId" = NULLIF(${structureId ?? ''}, ''))
          OR (a.scope = 'SUBTREE' AND a."structureId" IN (SELECT id FROM ancestors))
          OR (a.scope = 'SELF' AND m."userId" = NULLIF(${userId ?? ''}, '')
            AND (a."structureId" IS NULL OR a."structureId" = NULLIF(${structureId ?? ''}, ''))))
      LEFT JOIN iam."Role" r ON r.id = a."roleId" AND r."companyId" = m."companyId" AND r.active
        AND (a.scope <> 'COMPANY' OR r.level = 'COMPANY')
      LEFT JOIN iam."RolePermission" rp ON rp."roleId" = r.id AND rp."companyId" = m."companyId"
        AND rp.context = 'COMPANY'
      LEFT JOIN iam."Permission" p ON p.id = rp."permissionId" AND p.context = 'COMPANY'
      WHERE m."companyId" = ${companyId} AND m."userId" = ${user.sub}
        AND m.status = 'ACTIVE' AND m."validFrom" <= statement_timestamp()
        AND (m."validUntil" IS NULL OR m."validUntil" > statement_timestamp())
        AND (NULLIF(${structureId ?? ''}, '')::text IS NULL OR EXISTS (SELECT 1 FROM ancestors))
    `
        .returnsRow({
          category: 'pg/text@1',
          features: 'pg/text@1',
          membership: 'pg/text@1',
          role: 'pg/text@1',
          permission: 'pg/text@1',
        })
        .build(),
    );
    if (
      !rows.length ||
      features.some((code) => !rows[0].features.split(',').includes(code))
    )
      return false;

    const restricted = ['GUEST', 'EXEMPT'].includes(rows[0].category);
    const safeRead = new Set(['risk.read', 'hazard.read', 'equipment.read']);
    if (
      restricted &&
      (required.roles?.length ||
        (required.feature && !required.permissions?.length))
    )
      return false;
    const roles = restricted
      ? []
      : [...new Set(rows.map((row) => row.role).filter(Boolean))];
    const permissions = [
      ...new Set(
        rows
          .map((row) => row.permission)
          .filter(
            (code) =>
              code && (!restricted || (rows[0].features && safeRead.has(code))),
          ),
      ),
    ];
    if (
      required.roles?.length &&
      !required.roles.some((code) => roles.includes(code))
    )
      return false;
    if (required.permissions?.some((code) => !permissions.includes(code)))
      return false;
    user.companyAccess = {
      companyId,
      membershipId: rows[0].membership,
      structureId,
      userId,
      roles,
      permissions,
    };
    return true;
  }
}
