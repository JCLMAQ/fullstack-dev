import * as Prisma from '@db/prisma';
import { Organization } from '@db/prisma';
import {
  createData,
  uniqueWhere,
  PrismaClientService,
  updateRow,
  projectFields,
  readPage,
} from '@db/prisma-client';
import { Injectable, NotFoundException } from '@nestjs/common';

function organizationDto(row: Omit<Organization, 'address'> & { address: unknown }): Organization {
  return { ...row, address: row.address as Prisma.Prisma.JsonValue };
}

@Injectable()
export class OrganizationsService {
  constructor(private prisma: PrismaClientService) {}

  async organization(
    organizationWhereUniqueInput: Prisma.OrganizationWhereUniqueInput
  ): Promise<Organization | null> {
    const row = await this.prisma.db.orm.public.Organization
      .where(uniqueWhere('Organization', organizationWhereUniqueInput)).first();
    return row && organizationDto(row);
  }

  async organizations(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.OrganizationWhereUniqueInput;
    where?: Prisma.OrganizationWhereInput;
    orderBy?: Prisma.OrganizationOrderByWithRelationInput;
    include?: Prisma.OrganizationInclude;
  }): Promise<Organization[]> {
    const { skip, take, cursor, where, orderBy, include } = params;
    return readPage(this.prisma.db, 'Organization', { skip, take, cursor, where, orderBy },
      (query) => projectFields('Organization', query, { include }).all());
  }

  async createOrganization(data: Prisma.OrganizationCreateInput): Promise<Organization> {
    return organizationDto(await this.prisma.db.orm.public.Organization.create(createData('Organization', data)));
  }

  async updateOrganization(params: {
    where: Prisma.OrganizationWhereUniqueInput;
    data: Prisma.OrganizationUpdateInput;
  }): Promise<Organization> {
    const { data, where } = params;
    return organizationDto(await updateRow(this.prisma.db, 'Organization', where, data,
      (query, values) => query.updateFirst(values),
    ));
  }

  async deleteOrganization(where: Prisma.OrganizationWhereUniqueInput): Promise<Organization> {
    const deleted = await this.prisma.db.orm.public.Organization.where(uniqueWhere('Organization', where)).deleteFirst();
    if (!deleted) throw new NotFoundException('Organization not found');
    return organizationDto(deleted);
  }

  // Méthodes spécifiques aux organisations

  async getOrganizationWithRelations(
    organizationWhereUniqueInput: Prisma.OrganizationWhereUniqueInput,
    includeOptions?: {
      members?: boolean;
      posts?: boolean;
      groups?: boolean;
      files?: boolean;
      tasks?: boolean;
      todos?: boolean;
      orgEmails?: boolean;
      orgDomains?: boolean;
      subOrganizations?: boolean;
      mainOrganization?: boolean;
    }
  ): Promise<Organization | null> {
    const include: Prisma.OrganizationInclude = {};

    if (includeOptions?.members) include.Members = true;
    if (includeOptions?.posts) include.Posts = true;
    if (includeOptions?.groups) include.Groups = true;
    if (includeOptions?.files) include.Files = true;
    if (includeOptions?.tasks) include.Tasks = true;
    if (includeOptions?.todos) include.Todos = true;
    if (includeOptions?.orgEmails) include.OrgEmails = true;
    if (includeOptions?.orgDomains) include.OrgDomains = true;
    if (includeOptions?.subOrganizations) include.OrgEntity = true;
    if (includeOptions?.mainOrganization) include.mainOrg = true;

    const query = this.prisma.db.orm.public.Organization.where(uniqueWhere('Organization', organizationWhereUniqueInput));
    return projectFields('Organization', query, { include }).first();
  }

  async getSubOrganizations(parentOrgId: string): Promise<Organization[]> {
    const db = this.prisma.db;
    const organizations = await db.orm.public.Organization
      .where({ mainOrgId: parentOrgId, isDeleted: 0 })
      .orderBy((row) => row.name.asc())
      .all();
    return organizations.map(organizationDto);
  }

  async getRootOrganizations(): Promise<Organization[]> {
    const db = this.prisma.db;
    const organizations = await db.orm.public.Organization
      .where({ mainOrgId: null, isDeleted: 0 })
      .orderBy((row) => row.name.asc())
      .all();
    return organizations.map(organizationDto);
  }
}
