import { ActiveUser, ActiveUserData } from '@be/common';
import { companyRights } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { IsEmail, Matches, MaxLength } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { CompanyAccess } from './authorization/company-access';
import type { Tx } from './billing-documents';

class NewWorkspace {
  @Matches(/\S/) @MaxLength(180) name!: string;
}
class Invite {
  @IsEmail() @MaxLength(254) email!: string;
}

async function link(tx: Tx, companyId: string, userId: string, action: string) {
  await tx.execute(
    tx.raw.sql`INSERT INTO public."_OrganizationToUser" ("A","B")
    VALUES (${companyId},${userId}) ON CONFLICT DO NOTHING`
      .affectedCount()
      .build(),
  );
  await tx.orm.audit.AuditLog.create({
    companyId,
    actorId: userId,
    action,
    success: true,
  });
}

@Controller('discovery')
export class DiscoveryController {
  constructor(private readonly prisma: PrismaClientService) {}

  @Get()
  async list(@ActiveUser() user: ActiveUserData) {
    const db = this.prisma.db;
    const companies = await db.query(
      db.raw.sql`
      SELECT m.id, m.status, c."legalName" AS name, c.id AS company,
        EXISTS (
          SELECT 1 FROM iam."RoleAssignment" a
          JOIN iam."Role" r ON r.id=a."roleId" AND r."companyId"=c.id
          WHERE a."membershipId"=m.id AND a."companyId"=c.id AND a.active
            AND a."revokedAt" IS NULL AND a."validFrom"<=statement_timestamp()
            AND (a."validUntil" IS NULL OR a."validUntil">statement_timestamp())
            AND a.scope='COMPANY' AND r.active AND r.code='COMPANY_ADMIN'
        ) AS admin
      FROM iam."Membership" m JOIN organization."Company" c ON c.id=m."companyId"
      WHERE m."userId"=${user.sub} AND m.status IN ('ACTIVE','INVITED') AND c.status='ACTIVE'
        AND m."validFrom"<=statement_timestamp() AND (m."validUntil" IS NULL OR m."validUntil">statement_timestamp())
      ORDER BY c."legalName"`
        .returnsRow({
          id: 'pg/text@1',
          status: 'pg/text@1',
          name: 'pg/text@1',
          company: 'pg/text@1',
          admin: 'pg/bool@1',
        })
        .build(),
    );
    return { userId: user.sub, companies };
  }

  @Post('create')
  async create(
    @ActiveUser() user: ActiveUserData,
    @Body() input: NewWorkspace,
  ) {
    const name = input.name.trim();
    return this.prisma.db.transaction(async (tx) => {
      const { iam, organization } = tx.orm;
      // Serialise concurrent submissions for the same founder.
      await tx.query(
        tx.raw.sql`SELECT id FROM public."User" WHERE id=${user.sub} FOR UPDATE`
          .returnsRow({ id: 'pg/text@1' })
          .build(),
      );
      if (
        await iam.Membership.where({
          userId: user.sub,
          status: 'ACTIVE',
        }).first()
      )
        throw new ConflictException('Vous appartenez déjà à une entreprise.');
      if (await tx.orm.public.Organization.where({ name }).first())
        throw new ConflictException('Ce nom est déjà utilisé.');
      const { id: companyId } = await tx.orm.public.Organization.create({
        name,
        emailITAdmin: user.email,
        isPublic: false,
      });
      await organization.Company.create({
        id: companyId,
        code: randomUUID(),
        legalName: name,
      });
      const member = await iam.Membership.create({
        companyId,
        userId: user.sub,
        kind: 'INTERNAL',
        status: 'ACTIVE',
      });
      const permissions = await iam.Permission.where({
        context: 'COMPANY',
      }).all();
      for (const code of ['COMPANY_ADMIN', 'WORKER'] as const) {
        const template = await iam.RoleTemplate.where({
          code,
          active: true,
        }).first();
        if (!template)
          throw new ServiceUnavailableException(
            'Catalogue des rôles indisponible.',
          );
        const role = await iam.Role.create({
          companyId,
          code,
          templateId: template.id,
          name: template.name,
          level: template.level,
        });
        await iam.RolePermission.createAndCount(
          companyRights[code].map((action) => {
            const permission = permissions.find((p) => p.code === action);
            if (!permission)
              throw new ServiceUnavailableException(
                'Catalogue des permissions incomplet.',
              );
            return { companyId, roleId: role.id, permissionId: permission.id };
          }),
        );
        if (code === 'COMPANY_ADMIN')
          await iam.RoleAssignment.create({
            companyId,
            membershipId: member.id,
            roleId: role.id,
            scope: 'COMPANY',
            grantedById: user.sub,
          });
      }
      await link(tx, companyId, user.sub, 'company.create');
      return { companyId };
    });
  }

  @Post(':companyId/invite')
  @CompanyAccess({ roles: ['COMPANY_ADMIN'], permissions: ['member.invite'] })
  async invite(
    @ActiveUser() user: ActiveUserData,
    @Param('companyId') companyId: string,
    @Body() input: Invite,
  ) {
    return this.prisma.db.transaction(async (tx) => {
      const { iam } = tx.orm;
      const target = await tx.orm.public.User.where({
        email: input.email.toLowerCase(),
        isDeleted: 0,
        isDeletedDT: null,
        isSuspended: null,
      })
        .select('id')
        .first();
      if (!target)
        throw new NotFoundException(
          'Le destinataire doit d’abord créer son compte.',
        );
      if (await iam.Membership.where({ companyId, userId: target.id }).first())
        throw new ConflictException(
          'Ce compte est déjà lié à cette entreprise.',
        );
      const role = await iam.Role.where({
        companyId,
        code: 'WORKER',
        active: true,
      }).first();
      if (!role) throw new ConflictException('Rôle travailleur indisponible.');
      const member = await iam.Membership.create({
        companyId,
        userId: target.id,
        kind: 'INTERNAL',
        status: 'INVITED',
      });
      await iam.RoleAssignment.create({
        companyId,
        membershipId: member.id,
        roleId: role.id,
        scope: 'SELF',
        grantedById: user.sub,
      });
      await tx.orm.audit.AuditLog.create({
        companyId,
        actorId: user.sub,
        action: 'member.invite',
        resource: member.id,
        success: true,
      });
      return { success: true };
    });
  }

  @Post(':id/accept')
  async accept(@ActiveUser() user: ActiveUserData, @Param('id') id: string) {
    return this.prisma.db.transaction(async (tx) => {
      const rows = await tx.query(
        tx.raw.sql`UPDATE iam."Membership" m SET status='ACTIVE'
        FROM organization."Company" c WHERE c.id=m."companyId" AND c.status='ACTIVE'
        AND m.id=${id} AND m."userId"=${user.sub} AND m.status='INVITED'
        AND m."validFrom"<=statement_timestamp() AND (m."validUntil" IS NULL OR m."validUntil">statement_timestamp())
        RETURNING m."companyId"`
          .returnsRow({ companyId: 'pg/text@1' })
          .build(),
      );
      if (!rows.length) throw new NotFoundException('Invitation indisponible.');
      const { companyId } = rows[0];
      await link(tx, companyId, user.sub, 'member.accept');
      return { companyId };
    });
  }
}
