import { OrgEmail, Prisma } from '@db/prisma';
import { isUniqueViolation, PrismaClientService } from '@db/prisma-client';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}



@Injectable()
export class OrgEmailsService {
  constructor(private readonly prisma: PrismaClientService) {}

  /**
   * Creates a new organization email
   */
  async create(data: Prisma.OrgEmailCreateInput): Promise<OrgEmail> {
    try {
      return await this.prisma.query('OrgEmail').create({
        data,
        include: {
          org: true,
          OrgEmailUseTos: true,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already exists for this organization');
      }
      throw new BadRequestException(`Failed to create organization email: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Creates multiple organization emails in a transaction
   */
  async createMany(data: Prisma.OrgEmailCreateInput[]): Promise<OrgEmail[]> {
    try {
      const results = await this.prisma.transaction(async (query) => {
        const rows = [];
        for (const emailData of data) {
          rows.push(await query('OrgEmail').create({
            data: emailData,
            include: {
              org: true,
              OrgEmailUseTos: true,
            },
          }));
        }
        return rows;
      });
      return results;
    } catch (error) {
      throw new BadRequestException(`Failed to create organization emails: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Finds all organization emails with optional filters
   */
  async findAll(params?: {
    skip?: number;
    take?: number;
    cursor?: Prisma.OrgEmailWhereUniqueInput;
    where?: Prisma.OrgEmailWhereInput;
    orderBy?: Prisma.OrgEmailOrderByWithRelationInput;
    includeDeleted?: boolean;
  }): Promise<OrgEmail[]> {
    const { skip, take, cursor, where, orderBy, includeDeleted = false } = params || {};

    const whereClause = includeDeleted
      ? where
      : { ...where, isDeleted: 0 };

    return this.prisma.query('OrgEmail').findMany({
      skip,
      take,
      cursor,
      where: whereClause,
      orderBy,
      include: {
        org: true,
        OrgEmailUseTos: true,
      },
    });
  }

  /**
   * Finds organization emails by organization ID
   */
  async findByOrganization(orgId: string, includeDeleted = false): Promise<OrgEmail[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmail.where({ orgId, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .orderBy((row) => row.createdAt.desc())
      .include('org')
      .include('OrgEmailUseTos')
      .all();
  }

  /**
   * Finds organization emails by email pattern (search)
   */
  async findByEmailPattern(pattern: string, includeDeleted = false): Promise<OrgEmail[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmail.where(includeDeleted ? {} : { isDeleted: 0 })
      .where((row) => row.email.ilike(`%${pattern}%`))
      .orderBy((row) => row.email.asc())
      .include('org')
      .include('OrgEmailUseTos')
      .all();
  }

  /**
   * Finds a unique organization email by ID
   */
  async findOne(id: number, includeDeleted = false): Promise<OrgEmail | null> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmail.where({ id, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .include('org')
      .include('OrgEmailUseTos')
      .first();
  }

  /**
   * Finds a unique organization email by ID or throws exception
   */
  async findOneOrThrow(id: number, includeDeleted = false): Promise<OrgEmail> {
    const orgEmail = await this.findOne(id, includeDeleted);
    if (!orgEmail) {
      throw new NotFoundException(`Organization email with ID ${id} not found`);
    }
    return orgEmail;
  }

  /**
   * Updates an organization email
   */
  async update(id: number, data: Prisma.OrgEmailUpdateInput): Promise<OrgEmail> {
    try {
      await this.findOneOrThrow(id);

      return await this.prisma.query('OrgEmail').update({
        where: { id },
        data: {
          ...data,
          updatedAt: new Date(),
        },
        include: {
          org: true,
          OrgEmailUseTos: true,
        },
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already exists for this organization');
      }
      throw new BadRequestException(`Failed to update organization email: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Soft deletes an organization email
   */
  async remove(id: number): Promise<OrgEmail> {
    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmail.where({ id, isDeleted: 0 })
      .include('org')
      .include('OrgEmailUseTos')
      .updateFirst({
        isDeleted: 1,
        isDeletedDT: new Date(),
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email with ID ${id} not found`);
    return updated;
  }

  /**
   * Restores a soft-deleted organization email
   */
  async restore(id: number): Promise<OrgEmail> {
    const orgEmail = await this.findOne(id, true);
    if (!orgEmail) {
      throw new NotFoundException(`Organization email with ID ${id} not found`);
    }

    if (orgEmail.isDeleted === 0) {
      throw new BadRequestException('Organization email is not deleted');
    }

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmail.where({ id, isDeleted: orgEmail.isDeleted })
      .include('org')
      .include('OrgEmailUseTos')
      .updateFirst({
        isDeleted: 0,
        isDeletedDT: null,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email with ID ${id} not found`);
    return updated;
  }

  /**
   * Permanently deletes an organization email
   */
  async hardDelete(id: number): Promise<void> {
    const db = await this.prisma.getPrisma8();
    const deleted = await db.orm.public.OrgEmail.where({ id }).deleteFirst();
    if (!deleted) throw new NotFoundException(`Organization email with ID ${id} not found`);
  }

  /**
   * Toggles the published status of an organization email
   */
  async togglePublished(id: number): Promise<OrgEmail> {
    const orgEmail = await this.findOneOrThrow(id);

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmail.where({ id, isDeleted: 0 })
      .include('org')
      .include('OrgEmailUseTos')
      .updateFirst({
        published: !orgEmail.published,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email with ID ${id} not found`);
    return updated;
  }

  /**
   * Toggles the public visibility of an organization email
   */
  async togglePublic(id: number): Promise<OrgEmail> {
    const orgEmail = await this.findOneOrThrow(id);

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmail.where({ id, isDeleted: 0 })
      .include('org')
      .include('OrgEmailUseTos')
      .updateFirst({
        isPublic: !orgEmail.isPublic,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email with ID ${id} not found`);
    return updated;
  }

  /**
   * Gets count of organization emails with optional filters
   */
  async count(where?: Prisma.OrgEmailWhereInput, includeDeleted = false): Promise<number> {
    const whereClause = includeDeleted
      ? where
      : { ...where, isDeleted: 0 };

    return this.prisma.query('OrgEmail').count({
      where: whereClause,
    });
  }

  /**
   * Gets organization email statistics
   */
  async getStatistics(): Promise<{
    total: number;
    published: number;
    deleted: number;
    public: number;
    private: number;
    byOrganization: Array<{ orgId: string; count: number; orgName?: string }>;
  }> {
    const db = await this.prisma.getPrisma8();
    const [total, published, deleted, publicEmails, privateEmails, byOrganization] =
      await Promise.all([
        db.orm.public.OrgEmail.aggregate((row) => ({ total: row.count() })).then(
          ({ total }) => total,
        ),
        db.orm.public.OrgEmail.where({ published: true, isDeleted: 0 })
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.orm.public.OrgEmail
          .where((row) => row.isDeleted.gt(0))
          .aggregate((row) => ({ total: row.count() })).then(({ total }) => total),
        db.orm.public.OrgEmail.where({ isPublic: true, isDeleted: 0 })
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.orm.public.OrgEmail.where({ isPublic: false, isDeleted: 0 })
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.query(db.raw.sql`
          SELECT "orgId", COUNT(*) AS "count"
          FROM "public"."OrgEmail"
          WHERE "isDeleted" = 0
          GROUP BY "orgId"
          ORDER BY "count" DESC
        `.returnsRow({ orgId: 'pg/text@1', count: 'pg/int8@1' }).build()),
      ]);

    // Get organization names for the statistics
    const orgIds = byOrganization.map(item => item.orgId);
    const organizations = await db.orm.public.Organization
      .select('id', 'name')
      .where((row) => row.id.in(orgIds))
      .all();

    const orgMap = new Map(organizations.map(org => [org.id, org.name]));

    return {
      total,
      published,
      deleted,
      public: publicEmails,
      private: privateEmails,
      byOrganization: byOrganization.map(item => ({
        orgId: item.orgId,
        count: Number(item.count),
        orgName: orgMap.get(item.orgId),
      })),
    };
  }

  /**
   * Bulk update organization emails
   */
  async bulkUpdate(
    where: Prisma.OrgEmailWhereInput,
    data: Prisma.OrgEmailUpdateInput
  ): Promise<{ count: number }> {
    const result = await this.prisma.query('OrgEmail').updateMany({
      where: { ...where, isDeleted: 0 },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });

    return { count: result.count };
  }

  /**
   * Bulk soft delete organization emails
   */
  async bulkDelete(where: Prisma.OrgEmailWhereInput): Promise<{ count: number }> {
    const result = await this.prisma.query('OrgEmail').updateMany({
      where: { ...where, isDeleted: 0 },
      data: {
        isDeleted: 1,
        isDeletedDT: new Date(),
        updatedAt: new Date(),
      },
    });

    return { count: result.count };
  }

  /**
   * Gets published organization emails for a specific organization
   */
  async getPublishedByOrganization(orgId: string): Promise<OrgEmail[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmail.where({
      orgId,
      published: true,
      isDeleted: 0,
    })
      .include('org')
      .include('OrgEmailUseTos')
      .orderBy((row) => row.email.asc())
      .all();
  }

  /**
   * Gets public organization emails
   */
  async getPublicEmails(): Promise<OrgEmail[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmail.where({
      isPublic: true,
      published: true,
      isDeleted: 0,
    })
      .include('org')
      .include('OrgEmailUseTos')
      .orderBy((row) => row.email.asc())
      .all();
  }

  /**
   * Validates email format and organization existence
   */
  async validateEmailData(email: string, orgId: string): Promise<{ isValid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      errors.push('Invalid email format');
    }

    // Check if organization exists
    const db = await this.prisma.getPrisma8();
    const orgExists =
      (await db.orm.public.Organization.where({ id: orgId, isDeleted: 0 }).first()) ?? null;

    if (!orgExists) {
      errors.push('Organization does not exist');
    }

    // Check for duplicate email in the same organization
    const existingEmail =
      (await db.orm.public.OrgEmail.where({
        email,
        orgId,
        isDeleted: 0,
      }).first()) ?? null;

    if (existingEmail) {
      errors.push('Email already exists for this organization');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }
}
