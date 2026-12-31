import type { ActiveUserData } from '@be/common';
import type { PrismaClientService } from '@db/prisma-client';
export async function platformPermissions(
  prisma: PrismaClientService,
  user: ActiveUserData,
) {
  const db = prisma.db;
  const rows = await db.query(
    db.raw.sql`
      SELECT p.code FROM platform."PlatformRoleAssignment" a
      JOIN platform."PlatformRole" r ON r.id=a."roleId" AND r.active
      JOIN platform."PlatformRolePermission" rp ON rp."roleId"=r.id
      JOIN iam."Permission" p ON p.id=rp."permissionId" AND p.context='PLATFORM'
      WHERE a."userId"=${user.sub} AND a.active AND a."revokedAt" IS NULL
      AND a."validFrom"<=now() AND (a."validUntil" IS NULL OR a."validUntil">now())
      AND (p.code LIKE 'billing.%' OR p.code = 'crm.manage')`
      .returnsRow({ code: 'pg/text@1' })
      .build(),
  );
  return rows.map((row) => row.code);
}
