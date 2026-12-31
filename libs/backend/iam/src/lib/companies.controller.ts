import { ActiveUser, ActiveUserData } from '@be/common';
import { PrismaClientService } from '@db/prisma-client';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { platformPermissions } from './authorization/platform-permissions';

class CompanyInput {
  @Matches(/^[A-Za-z0-9_-]{1,48}$/) code!: string;
  @Matches(/\S/) @MaxLength(180) legalName!: string;
  @IsOptional() @IsString() @MaxLength(180) tradeName?: string;
  @IsOptional() @IsString() @MaxLength(40) enterpriseNumber?: string;
  @IsOptional() @IsString() @MaxLength(40) vatNumber?: string;
  @IsOptional() @IsString() @MaxLength(60) legalForm?: string;
}
class NewCompany extends CompanyInput {
  @IsEmail() @MaxLength(254) emailITAdmin!: string;
}
class SiteInput {
  @Matches(/^[A-Za-z0-9_-]{1,48}$/) code!: string;
  @Matches(/\S/) @MaxLength(180) name!: string;
  @Matches(/\S/) @MaxLength(80) type!: string;
}
class ContactInput {
  @Matches(/\S/) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(100) position?: string;
  @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @IsOptional()
  @Matches(/^[+\d() .-]*\d[\d() .-]*$/)
  @MaxLength(35)
  phone?: string;
}
class InteractionInput {
  @IsIn(['NOTE', 'CALL', 'EMAIL', 'MEETING']) channel!: string;
  @IsIn(['PROSPECT', 'QUALIFIED', 'OFFER', 'CUSTOMER', 'LOST']) stage!: string;
  @Matches(/\S/) @MaxLength(3000) summary!: string;
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  followUp?: string;
  @IsOptional() @Matches(/\S/) @MaxLength(100) contactId?: string;
}
function identity(input: CompanyInput) {
  return {
    code: input.code.toUpperCase(),
    legalName: input.legalName.trim(),
    tradeName: input.tradeName?.trim() || null,
    enterpriseNumber: input.enterpriseNumber?.trim() || null,
    vatNumber: input.vatNumber?.trim() || null,
    legalForm: input.legalForm?.trim() || null,
  };
}

@Controller('platform/companies')
export class CompaniesController {
  constructor(private readonly prisma: PrismaClientService) {}

  private async authorize(user: ActiveUserData, id?: string) {
    const permissions = await platformPermissions(this.prisma, user);
    if (!permissions.includes('crm.manage')) throw new ForbiddenException();
    if (
      id &&
      !(await this.prisma.db.orm.organization.Company.where({ id }).first())
    )
      throw new NotFoundException();
    return permissions;
  }

  @Get()
  async list(@ActiveUser() user: ActiveUserData) {
    const permissions = await this.authorize(user);
    const db = this.prisma.db;
    const companies = await db.orm.organization.Company.orderBy((c) =>
      c.legalName.asc(),
    ).all();
    const latest = await db.query(
      db.raw
        .sql`SELECT DISTINCT ON ("companyId") "companyId",stage, coalesce("followUp",'') AS due FROM platform."CustomerInteraction" ORDER BY "companyId","createdAt" DESC,id DESC`
        .returnsRow({
          companyId: 'pg/text@1',
          stage: 'pg/text@1',
          due: 'pg/text@1',
        })
        .build(),
    );
    const stages = new Map(latest.map((x) => [x.companyId, x]));
    const subscriptions = permissions.includes('billing.subscription.manage')
      ? await db.orm.billing.Subscription.select(
          'companyId',
          'status',
          'ends',
          'seats',
        )
          .include('price', (p) => p.select('name'))
          .all()
      : [];
    const contracts = new Map(subscriptions.map((s) => [s.companyId, s]));
    return companies.map((c) => ({
      ...c,
      stage: stages.get(c.id)?.stage,
      due: stages.get(c.id)?.due,
      subscription: contracts.get(c.id),
    }));
  }

  @Get(':id')
  async detail(
    @ActiveUser() user: ActiveUserData,
    @Param('id') companyId: string,
  ) {
    await this.authorize(user, companyId);
    const { organization, iam, platform } = this.prisma.db.orm;
    const structures = await organization.Structure.where({ companyId })
      .include('type', (t) => t.select('name'))
      .all();
    const members = await iam.Membership.where({ companyId })
      .include('user', (u) => u.select('firstName', 'lastName', 'email'))
      .all();
    const assignments = await iam.RoleAssignment.where({
      companyId,
      active: true,
      revokedAt: null,
    })
      .include('role', (r) => r.select('name', 'active'))
      .all();
    const now = new Date();
    const roles = assignments
      .filter(
        (a) =>
          a.role?.active &&
          a.validFrom <= now &&
          (!a.validUntil || a.validUntil > now),
      )
      .map((a) => ({
        membershipId: a.membershipId,
        structureId: a.structureId,
        name: a.role?.name,
      }));
    const contacts = await platform.CustomerContact.where({ companyId })
      .orderBy((c) => c.name.asc())
      .all();
    const history = await platform.CustomerInteraction.where({ companyId })
      .include('actor', (a) => a.select('firstName', 'lastName'))
      .orderBy((i) => i.createdAt.desc())
      .all();
    return { structures, members, roles, contacts, history };
  }

  @Post()
  async create(@ActiveUser() user: ActiveUserData, @Body() input: NewCompany) {
    await this.authorize(user);
    const fields = identity(input);
    await this.checkUnique(fields);
    return this.prisma.db.transaction(async ({ orm }) => {
      if (
        await orm.public.Organization.where({ name: fields.legalName }).first()
      )
        throw new ConflictException('Cette organisation existe déjà.');

      const org = await orm.public.Organization.create({
        name: fields.legalName,
        emailITAdmin: input.emailITAdmin,
        isPublic: false,
      });
      const company = await orm.organization.Company.create({
        id: org.id,
        ...fields,
      });
      await orm.audit.AuditLog.create({
        companyId: org.id,
        actorId: user.sub,
        action: 'company.create',
        success: true,
      });
      return company;
    });
  }

  private async checkUnique(fields: ReturnType<typeof identity>, id?: string) {
    const companies = this.prisma.db.orm.organization.Company;
    const byCode = await companies.where({ code: fields.code }).first();
    const byNumber =
      fields.enterpriseNumber &&
      (await companies
        .where({ enterpriseNumber: fields.enterpriseNumber })
        .first());
    if ((byCode && byCode.id !== id) || (byNumber && byNumber.id !== id))
      throw new ConflictException('Code ou numéro d’entreprise déjà utilisé.');
  }

  @Post(':id')
  async edit(
    @ActiveUser() user: ActiveUserData,
    @Param('id') id: string,
    @Body() input: CompanyInput,
  ) {
    await this.authorize(user, id);
    const fields = identity(input);
    await this.checkUnique(fields, id);
    return this.prisma.db.transaction(async ({ orm }) => {
      const company = await orm.organization.Company.where({ id }).updateFirst(
        fields,
      );
      await orm.audit.AuditLog.create({
        companyId: id,
        actorId: user.sub,
        action: 'company.update',
        success: true,
      });
      return company;
    });
  }

  @Post(':id/structures')
  async site(
    @ActiveUser() user: ActiveUserData,
    @Param('id') companyId: string,
    @Body() input: SiteInput,
  ) {
    await this.authorize(user, companyId);
    return this.prisma.db.transaction(async ({ orm }) => {
      const code = input.code.toUpperCase();
      const organization = orm.organization;
      if (await organization.Structure.where({ companyId, code }).first())
        throw new ConflictException('Ce code de structure existe déjà.');
      const name = input.type.trim();
      const type =
        (await organization.StructureType.where({ companyId, name }).first()) ??
        (await organization.StructureType.create({
          companyId,
          name,
          code: name.toUpperCase(),
        }));
      return organization.Structure.create({
        companyId,
        code,
        typeId: type.id,
        name: input.name.trim(),
      });
    });
  }

  @Post(':id/contacts')
  async contact(
    @ActiveUser() user: ActiveUserData,
    @Param('id') companyId: string,
    @Body() input: ContactInput,
  ) {
    await this.authorize(user, companyId);
    if (!input.email && !input.phone)
      throw new BadRequestException('Indiquez un e-mail ou un téléphone.');
    return this.prisma.db.orm.platform.CustomerContact.create({
      companyId,
      name: input.name.trim(),
      position: input.position?.trim() || null,
      email: input.email || null,
      phone: input.phone || null,
    });
  }

  @Post(':id/interactions')
  async interaction(
    @ActiveUser() user: ActiveUserData,
    @Param('id') companyId: string,
    @Body() input: InteractionInput,
  ) {
    await this.authorize(user, companyId);
    const platform = this.prisma.db.orm.platform;
    if (
      input.contactId &&
      !(await platform.CustomerContact.where({
        companyId,
        id: input.contactId,
      }).first())
    )
      throw new BadRequestException('Contact inconnu.');
    return platform.CustomerInteraction.create({
      companyId,
      actorId: user.sub,
      stage: input.stage,
      channel: input.channel,
      summary: input.summary.trim(),
      contactId: input.contactId || null,
      followUp: input.followUp || null,
    });
  }
}
