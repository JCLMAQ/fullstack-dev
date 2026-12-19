import { OrgEmailUseTo, Prisma } from '@db/prisma';
import { isUniqueViolation, PrismaClientService } from '@db/prisma-client';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}



@Injectable()
export class OrgEmailUseTosService {
  constructor(private readonly prisma: PrismaClientService) {}

  /**
   * Creates a new organization email use to
   */
  async create(data: Prisma.OrgEmailUseToCreateInput): Promise<OrgEmailUseTo> {
    try {
      return await this.prisma.query('OrgEmailUseTo').create({
        data,
        include: {
          emailOrg: {
            include: {
              org: true,
            },
          },
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Use to configuration already exists for this email');
      }
      throw new BadRequestException(`Failed to create organization email use to: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Creates multiple organization email use tos in a transaction
   */
  async createMany(data: Prisma.OrgEmailUseToCreateInput[]): Promise<OrgEmailUseTo[]> {
    try {
      const results = await this.prisma.transaction(async (query) => {
        const rows = [];
        for (const useToData of data) {
          rows.push(await query('OrgEmailUseTo').create({
            data: useToData,
            include: {
              emailOrg: {
                include: {
                  org: true,
                },
              },
            },
          }));
        }
        return rows;
      });
      return results;
    } catch (error) {
      throw new BadRequestException(`Failed to create organization email use tos: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Finds all organization email use tos with optional filters
   */
  async findAll(params?: {
    skip?: number;
    take?: number;
    cursor?: Prisma.OrgEmailUseToWhereUniqueInput;
    where?: Prisma.OrgEmailUseToWhereInput;
    orderBy?: Prisma.OrgEmailUseToOrderByWithRelationInput;
    includeDeleted?: boolean;
  }): Promise<OrgEmailUseTo[]> {
    const { skip, take, cursor, where, orderBy, includeDeleted = false } = params || {};

    const whereClause = includeDeleted
      ? where
      : { ...where, isDeleted: 0 };

    return this.prisma.query('OrgEmailUseTo').findMany({
      skip,
      take,
      cursor,
      where: whereClause,
      orderBy,
      include: {
        emailOrg: {
          include: {
            org: true,
          },
        },
      },
    });
  }

  /**
   * Finds organization email use tos by email organization ID
   */
  async findByEmailOrg(emailOrgId: number, includeDeleted = false): Promise<OrgEmailUseTo[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmailUseTo.where({ emailOrgId, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .orderBy((row) => row.useTo.asc())
      .include('emailOrg', (email) => email.include('org'))
      .all();
  }

  /**
   * Finds organization email use tos by use to pattern (search)
   */
  async findByUseToPattern(pattern: string, includeDeleted = false): Promise<OrgEmailUseTo[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmailUseTo.where(includeDeleted ? {} : { isDeleted: 0 })
      .where((row) => row.useTo.ilike(`%${pattern}%`))
      .orderBy((row) => row.useTo.asc())
      .include('emailOrg', (email) => email.include('org'))
      .all();
  }

  /**
   * Finds active organization email use tos
   */
  async findActive(includeDeleted = false): Promise<OrgEmailUseTo[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmailUseTo.where({ isActiv: true, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .orderBy((row) => row.useTo.asc())
      .include('emailOrg', (email) => email.include('org'))
      .all();
  }

  /**
   * Finds inactive organization email use tos
   */
  async findInactive(includeDeleted = false): Promise<OrgEmailUseTo[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmailUseTo.where({ isActiv: false, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .orderBy((row) => row.useTo.asc())
      .include('emailOrg', (email) => email.include('org'))
      .all();
  }

  /**
   * Finds organization email use tos by organization ID (through email)
   */
  async findByOrganization(orgId: string, includeDeleted = false): Promise<OrgEmailUseTo[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmailUseTo.where(includeDeleted ? {} : { isDeleted: 0 })
      .where((row) => row.emailOrg.some((email) => email.orgId.eq(orgId)))
      .orderBy((row) => row.useTo.asc())
      .include('emailOrg', (email) => email.include('org'))
      .all();
  }

  /**
   * Finds a unique organization email use to by ID
   */
  async findOne(id: number, includeDeleted = false): Promise<OrgEmailUseTo | null> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmailUseTo.where({ id, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .include('emailOrg', (email) => email.include('org'))
      .first();
  }

  /**
   * Finds a unique organization email use to by ID or throws exception
   */
  async findOneOrThrow(id: number, includeDeleted = false): Promise<OrgEmailUseTo> {
    const orgEmailUseTo = await this.findOne(id, includeDeleted);
    if (!orgEmailUseTo) {
      throw new NotFoundException(`Organization email use to with ID ${id} not found`);
    }
    return orgEmailUseTo;
  }

  /**
   * Updates an organization email use to
   */
  async update(id: number, data: Prisma.OrgEmailUseToUpdateInput): Promise<OrgEmailUseTo> {
    try {
      await this.findOneOrThrow(id);

      return await this.prisma.query('OrgEmailUseTo').update({
        where: { id },
        data: {
          ...data,
          updatedAt: new Date(),
        },
        include: {
          emailOrg: {
            include: {
              org: true,
            },
          },
        },
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (isUniqueViolation(error)) {
        throw new ConflictException('Use to configuration already exists for this email');
      }
      throw new BadRequestException(`Failed to update organization email use to: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Soft deletes an organization email use to
   */
  async remove(id: number): Promise<OrgEmailUseTo> {
    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmailUseTo.where({ id, isDeleted: 0 })
      .include('emailOrg', (email) => email.include('org'))
      .updateFirst({
        isDeleted: 1,
        isDeletedDT: new Date(),
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email use to with ID ${id} not found`);
    return updated;
  }

  /**
   * Restores a soft-deleted organization email use to
   */
  async restore(id: number): Promise<OrgEmailUseTo> {
    const orgEmailUseTo = await this.findOne(id, true);
    if (!orgEmailUseTo) {
      throw new NotFoundException(`Organization email use to with ID ${id} not found`);
    }

    if (orgEmailUseTo.isDeleted === 0) {
      throw new BadRequestException('Organization email use to is not deleted');
    }

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmailUseTo.where({ id, isDeleted: orgEmailUseTo.isDeleted })
      .include('emailOrg', (email) => email.include('org'))
      .updateFirst({
        isDeleted: 0,
        isDeletedDT: null,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email use to with ID ${id} not found`);
    return updated;
  }

  /**
   * Permanently deletes an organization email use to
   */
  async hardDelete(id: number): Promise<void> {
    const db = await this.prisma.getPrisma8();
    const deleted = await db.orm.public.OrgEmailUseTo.where({ id }).deleteFirst();
    if (!deleted) throw new NotFoundException(`Organization email use to with ID ${id} not found`);
  }

  /**
   * Toggles the published status of an organization email use to
   */
  async togglePublished(id: number): Promise<OrgEmailUseTo> {
    const orgEmailUseTo = await this.findOneOrThrow(id);

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmailUseTo.where({ id, isDeleted: 0 })
      .include('emailOrg', (email) => email.include('org'))
      .updateFirst({
        published: !orgEmailUseTo.published,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email use to with ID ${id} not found`);
    return updated;
  }

  /**
   * Toggles the public visibility of an organization email use to
   */
  async togglePublic(id: number): Promise<OrgEmailUseTo> {
    const orgEmailUseTo = await this.findOneOrThrow(id);

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmailUseTo.where({ id, isDeleted: 0 })
      .include('emailOrg', (email) => email.include('org'))
      .updateFirst({
        isPublic: !orgEmailUseTo.isPublic,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email use to with ID ${id} not found`);
    return updated;
  }

  /**
   * Toggles the active status of an organization email use to
   */
  async toggleActive(id: number): Promise<OrgEmailUseTo> {
    const orgEmailUseTo = await this.findOneOrThrow(id);

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgEmailUseTo.where({ id, isDeleted: 0 })
      .include('emailOrg', (email) => email.include('org'))
      .updateFirst({
        isActiv: !orgEmailUseTo.isActiv,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization email use to with ID ${id} not found`);
    return updated;
  }

  /**
   * Gets count of organization email use tos with optional filters
   */
  async count(where?: Prisma.OrgEmailUseToWhereInput, includeDeleted = false): Promise<number> {
    const whereClause = includeDeleted
      ? where
      : { ...where, isDeleted: 0 };

    return this.prisma.query('OrgEmailUseTo').count({
      where: whereClause,
    });
  }

  /**
   * Gets organization email use to statistics
   */
  async getStatistics(): Promise<{
    total: number;
    published: number;
    deleted: number;
    public: number;
    private: number;
    active: number;
    inactive: number;
    byEmailOrg: Array<{ emailOrgId: number; count: number; email?: string }>;
    byUseTo: Array<{ useTo: string; count: number }>;
    byOrganization: Array<{ orgId: string; count: number; orgName?: string }>;
  }> {
    const db = await this.prisma.getPrisma8();
    const [
      total,
      published,
      deleted,
      publicUseTos,
      privateUseTos,
      active,
      inactive,
      byEmailOrg,
      byUseTo,
    ] = await Promise.all([
      db.orm.public.OrgEmailUseTo.aggregate((row) => ({ total: row.count() })).then(
        ({ total }) => total,
      ),
      db.orm.public.OrgEmailUseTo.where({ published: true, isDeleted: 0 })
        .aggregate((row) => ({ total: row.count() }))
        .then(({ total }) => total),
      db.orm.public.OrgEmailUseTo
        .where((row) => row.isDeleted.gt(0))
        .aggregate((row) => ({ total: row.count() })).then(({ total }) => total),
      db.orm.public.OrgEmailUseTo.where({ isPublic: true, isDeleted: 0 })
        .aggregate((row) => ({ total: row.count() }))
        .then(({ total }) => total),
      db.orm.public.OrgEmailUseTo.where({ isPublic: false, isDeleted: 0 })
        .aggregate((row) => ({ total: row.count() }))
        .then(({ total }) => total),
      db.orm.public.OrgEmailUseTo.where({ isActiv: true, isDeleted: 0 })
        .aggregate((row) => ({ total: row.count() }))
        .then(({ total }) => total),
      db.orm.public.OrgEmailUseTo.where({ isActiv: false, isDeleted: 0 })
        .aggregate((row) => ({ total: row.count() }))
        .then(({ total }) => total),
      db.query(db.raw.sql`
        SELECT "emailOrgId", COUNT(*) AS "count"
        FROM "public"."OrgEmailUseTo"
        WHERE "isDeleted" = 0
        GROUP BY "emailOrgId"
        ORDER BY "count" DESC
      `.returnsRow({ emailOrgId: 'pg/int4@1', count: 'pg/int8@1' }).build()),
      db.query(db.raw.sql`
        SELECT "useTo", COUNT(*) AS "count"
        FROM "public"."OrgEmailUseTo"
        WHERE "isDeleted" = 0
        GROUP BY "useTo"
        ORDER BY "count" DESC
      `.returnsRow({ useTo: 'pg/text@1', count: 'pg/int8@1' }).build()),
    ]);

    // Get email information for the statistics
    const emailOrgIds = byEmailOrg.map(item => item.emailOrgId);
    const emailOrgs = await db.orm.public.OrgEmail
      .where((row) => row.id.in(emailOrgIds))
      .include('org', (relation) => relation.select('id', 'name'))
      .all();

    const emailOrgMap = new Map(emailOrgs.map(email => [email.id, email]));

    // Group by organization
    const orgGrouping = new Map<string, number>();
    emailOrgs.forEach(email => {
      const currentCount = orgGrouping.get(email.orgId) || 0;
      const useToCount = Number(byEmailOrg.find(item => item.emailOrgId === email.id)?.count ?? 0n);
      orgGrouping.set(email.orgId, currentCount + useToCount);
    });

    const byOrganization = Array.from(orgGrouping.entries()).map(([orgId, count]) => {
      const org = emailOrgs.find(email => email.orgId === orgId)?.org;
      return {
        orgId,
        count,
        orgName: org?.name,
      };
    }).sort((a, b) => b.count - a.count);

    return {
      total,
      published,
      deleted,
      public: publicUseTos,
      private: privateUseTos,
      active,
      inactive,
      byEmailOrg: byEmailOrg.map(item => ({
        emailOrgId: item.emailOrgId,
        count: Number(item.count),
        email: emailOrgMap.get(item.emailOrgId)?.email,
      })),
      byUseTo: byUseTo.map(item => ({
        useTo: item.useTo,
        count: Number(item.count),
      })),
      byOrganization,
    };
  }

  /**
   * Bulk update organization email use tos
   */
  async bulkUpdate(
    where: Prisma.OrgEmailUseToWhereInput,
    data: Prisma.OrgEmailUseToUpdateInput
  ): Promise<{ count: number }> {
    const result = await this.prisma.query('OrgEmailUseTo').updateMany({
      where: { ...where, isDeleted: 0 },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });

    return { count: result.count };
  }

  /**
   * Bulk soft delete organization email use tos
   */
  async bulkDelete(where: Prisma.OrgEmailUseToWhereInput): Promise<{ count: number }> {
    const result = await this.prisma.query('OrgEmailUseTo').updateMany({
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
   * Bulk activate organization email use tos
   */
  async bulkActivate(where: Prisma.OrgEmailUseToWhereInput): Promise<{ count: number }> {
    const result = await this.prisma.query('OrgEmailUseTo').updateMany({
      where: { ...where, isDeleted: 0 },
      data: {
        isActiv: true,
        updatedAt: new Date(),
      },
    });

    return { count: result.count };
  }

  /**
   * Bulk deactivate organization email use tos
   */
  async bulkDeactivate(where: Prisma.OrgEmailUseToWhereInput): Promise<{ count: number }> {
    const result = await this.prisma.query('OrgEmailUseTo').updateMany({
      where: { ...where, isDeleted: 0 },
      data: {
        isActiv: false,
        updatedAt: new Date(),
      },
    });

    return { count: result.count };
  }

  /**
   * Gets published organization email use tos for a specific email
   */
  async getPublishedByEmailOrg(emailOrgId: number): Promise<OrgEmailUseTo[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmailUseTo.where({
      emailOrgId,
      published: true,
      isDeleted: 0,
    })
      .include('emailOrg', (relation) => relation.include('org'))
      .orderBy((row) => row.useTo.asc())
      .all();
  }

  /**
   * Gets public organization email use tos
   */
  async getPublicUseTos(): Promise<OrgEmailUseTo[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgEmailUseTo.where({
      isPublic: true,
      published: true,
      isDeleted: 0,
    })
      .include('emailOrg', (relation) => relation.include('org'))
      .orderBy((row) => row.useTo.asc())
      .all();
  }

  /**
   * Gets all unique use to values
   */
  async getUniqueUseTos(): Promise<string[]> {
    const db = await this.prisma.getPrisma8();
    const result = await db.orm.public.OrgEmailUseTo.where({ isDeleted: 0 })
      .select('useTo')
      .orderBy((row) => row.useTo.asc())
      .distinctOn('useTo')
      .all();
    return result.map((row) => row.useTo);
  }

  /**
   * Validates use to data and email organization existence
   */
  async validateUseToData(
    useTo: string,
    emailOrgId: number
  ): Promise<{ isValid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Basic use to validation
    if (!useTo || useTo.trim().length === 0) {
      errors.push('Use to cannot be empty');
    }

    if (useTo && useTo.length > 100) {
      errors.push('Use to must be less than 100 characters');
    }

    // Check if email organization exists
    const db = await this.prisma.getPrisma8();
    const emailOrgExists =
      (await db.orm.public.OrgEmail.where({ id: emailOrgId, isDeleted: 0 }).first()) ?? null;

    if (!emailOrgExists) {
      errors.push('Email organization does not exist');
    }

    // Check for duplicate use to for the same email organization
    const existingUseTo =
      (await db.orm.public.OrgEmailUseTo.where({
        useTo: useTo.trim(),
        emailOrgId,
        isDeleted: 0,
      }).first()) ?? null;

    if (existingUseTo) {
      errors.push('Use to already exists for this email organization');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }
}
