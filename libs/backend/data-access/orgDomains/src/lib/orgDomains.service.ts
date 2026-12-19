import { OrgDomain, Prisma } from '@db/prisma';
import { isUniqueViolation, PrismaClientService } from '@db/prisma-client';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}



@Injectable()
export class OrgDomainsService {
  constructor(private readonly prisma: PrismaClientService) {}

  /**
   * Creates a new organization domain
   */
  async create(data: Prisma.OrgDomainCreateInput): Promise<OrgDomain> {
    try {
      return await this.prisma.query('OrgDomain').create({
        data,
        include: {
          org: true,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Domain already exists for this organization');
      }
      throw new BadRequestException(`Failed to create organization domain: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Creates multiple organization domains in a transaction
   */
  async createMany(data: Prisma.OrgDomainCreateInput[]): Promise<OrgDomain[]> {
    try {
      const results = await this.prisma.transaction(async (query) => {
        const rows = [];
        for (const domainData of data) {
          rows.push(await query('OrgDomain').create({
            data: domainData,
            include: {
              org: true,
            },
          }));
        }
        return rows;
      });
      return results;
    } catch (error) {
      throw new BadRequestException(`Failed to create organization domains: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Finds all organization domains with optional filters
   */
  async findAll(params?: {
    skip?: number;
    take?: number;
    cursor?: Prisma.OrgDomainWhereUniqueInput;
    where?: Prisma.OrgDomainWhereInput;
    orderBy?: Prisma.OrgDomainOrderByWithRelationInput;
    includeDeleted?: boolean;
  }): Promise<OrgDomain[]> {
    const { skip, take, cursor, where, orderBy, includeDeleted = false } = params || {};

    const whereClause = includeDeleted
      ? where
      : { ...where, isDeleted: 0 };

    return this.prisma.query('OrgDomain').findMany({
      skip,
      take,
      cursor,
      where: whereClause,
      orderBy,
      include: {
        org: true,
      },
    });
  }

  /**
   * Finds organization domains by organization ID
   */
  async findByOrganization(orgId: string, includeDeleted = false): Promise<OrgDomain[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgDomain.where({ orgId, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .orderBy((row) => row.domainName.asc())
      .include('org')
      .all();
  }

  /**
   * Finds organization domains by domain name pattern (search)
   */
  async findByDomainPattern(pattern: string, includeDeleted = false): Promise<OrgDomain[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgDomain.where(includeDeleted ? {} : { isDeleted: 0 })
      .where((row) => row.domainName.ilike(`%${pattern}%`))
      .orderBy((row) => row.domainName.asc())
      .include('org')
      .all();
  }

  /**
   * Finds organization domains by extension
   */
  async findByExtension(extension: string, includeDeleted = false): Promise<OrgDomain[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgDomain.where({ extension: extension.toLowerCase(), ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .orderBy((row) => row.domainName.asc())
      .include('org')
      .all();
  }

  /**
   * Finds a unique organization domain by ID
   */
  async findOne(id: number, includeDeleted = false): Promise<OrgDomain | null> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgDomain.where({ id, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .include('org')
      .first();
  }

  /**
   * Finds a unique organization domain by ID or throws exception
   */
  async findOneOrThrow(id: number, includeDeleted = false): Promise<OrgDomain> {
    const orgDomain = await this.findOne(id, includeDeleted);
    if (!orgDomain) {
      throw new NotFoundException(`Organization domain with ID ${id} not found`);
    }
    return orgDomain;
  }

  /**
   * Finds organization domain by full domain (domainName + extension)
   */
  async findByFullDomain(fullDomain: string, includeDeleted = false): Promise<OrgDomain | null> {
    const parts = fullDomain.split('.');
    if (parts.length < 2) {
      throw new BadRequestException('Invalid domain format. Expected format: domain.extension');
    }

    const domainName = parts.slice(0, -1).join('.');
    const extension = parts[parts.length - 1];

    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgDomain.where({ domainName, extension, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .include('org')
      .first();
  }

  /**
   * Updates an organization domain
   */
  async update(id: number, data: Prisma.OrgDomainUpdateInput): Promise<OrgDomain> {
    try {
      await this.findOneOrThrow(id);

      return await this.prisma.query('OrgDomain').update({
        where: { id },
        data: {
          ...data,
          updatedAt: new Date(),
        },
        include: {
          org: true,
        },
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (isUniqueViolation(error)) {
        throw new ConflictException('Domain already exists for this organization');
      }
      throw new BadRequestException(`Failed to update organization domain: ${getErrorMessage(error)}`);
    }
  }

  /**
   * Soft deletes an organization domain
   */
  async remove(id: number): Promise<OrgDomain> {
    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgDomain.where({ id, isDeleted: 0 })
      .include('org')
      .updateFirst({
        isDeleted: 1,
        isDeletedDT: new Date(),
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization domain with ID ${id} not found`);
    return updated;
  }

  /**
   * Restores a soft-deleted organization domain
   */
  async restore(id: number): Promise<OrgDomain> {
    const orgDomain = await this.findOne(id, true);
    if (!orgDomain) {
      throw new NotFoundException(`Organization domain with ID ${id} not found`);
    }

    if (orgDomain.isDeleted === 0) {
      throw new BadRequestException('Organization domain is not deleted');
    }

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgDomain.where({ id, isDeleted: orgDomain.isDeleted })
      .include('org')
      .updateFirst({
        isDeleted: 0,
        isDeletedDT: null,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization domain with ID ${id} not found`);
    return updated;
  }

  /**
   * Permanently deletes an organization domain
   */
  async hardDelete(id: number): Promise<void> {
    const db = await this.prisma.getPrisma8();
    const deleted = await db.orm.public.OrgDomain.where({ id }).deleteFirst();
    if (!deleted) throw new NotFoundException(`Organization domain with ID ${id} not found`);
  }

  /**
   * Toggles the published status of an organization domain
   */
  async togglePublished(id: number): Promise<OrgDomain> {
    const orgDomain = await this.findOneOrThrow(id);

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgDomain.where({ id, isDeleted: 0 })
      .include('org')
      .updateFirst({
        published: !orgDomain.published,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization domain with ID ${id} not found`);
    return updated;
  }

  /**
   * Toggles the public visibility of an organization domain
   */
  async togglePublic(id: number): Promise<OrgDomain> {
    const orgDomain = await this.findOneOrThrow(id);

    const db = await this.prisma.getPrisma8();
    const updated = await db.orm.public.OrgDomain.where({ id, isDeleted: 0 })
      .include('org')
      .updateFirst({
        isPublic: !orgDomain.isPublic,
        updatedAt: new Date(),
      });
    if (!updated) throw new NotFoundException(`Organization domain with ID ${id} not found`);
    return updated;
  }

  /**
   * Gets count of organization domains with optional filters
   */
  async count(where?: Prisma.OrgDomainWhereInput, includeDeleted = false): Promise<number> {
    const whereClause = includeDeleted
      ? where
      : { ...where, isDeleted: 0 };

    return this.prisma.query('OrgDomain').count({
      where: whereClause,
    });
  }

  /**
   * Gets organization domain statistics
   */
  async getStatistics(): Promise<{
    total: number;
    published: number;
    deleted: number;
    public: number;
    private: number;
    byOrganization: Array<{ orgId: string; count: number; orgName?: string }>;
    byExtension: Array<{ extension: string; count: number }>;
    topDomains: Array<{ domainName: string; extension: string; count: number }>;
  }> {
    const db = await this.prisma.getPrisma8();
    const [
      total,
      published,
      deleted,
      publicDomains,
      privateDomains,
      byOrganization,
      byExtension,
    ] = await Promise.all([
      db.orm.public.OrgDomain.aggregate((row) => ({ total: row.count() })).then(
        ({ total }) => total,
      ),
      db.orm.public.OrgDomain.where({ published: true, isDeleted: 0 })
        .aggregate((row) => ({ total: row.count() }))
        .then(({ total }) => total),
      db.orm.public.OrgDomain
        .where((row) => row.isDeleted.gt(0))
        .aggregate((row) => ({ total: row.count() })).then(({ total }) => total),
      db.orm.public.OrgDomain.where({ isPublic: true, isDeleted: 0 })
        .aggregate((row) => ({ total: row.count() }))
        .then(({ total }) => total),
      db.orm.public.OrgDomain.where({ isPublic: false, isDeleted: 0 })
        .aggregate((row) => ({ total: row.count() }))
        .then(({ total }) => total),
      db.query(db.raw.sql`
        SELECT "orgId", COUNT(*) AS "count"
        FROM "public"."OrgDomain"
        WHERE "isDeleted" = 0
        GROUP BY "orgId"
        ORDER BY "count" DESC
      `.returnsRow({ orgId: 'pg/text@1', count: 'pg/int8@1' }).build()),
      db.query(db.raw.sql`
        SELECT "extension", COUNT(*) AS "count"
        FROM "public"."OrgDomain"
        WHERE "isDeleted" = 0
        GROUP BY "extension"
        ORDER BY "count" DESC
      `.returnsRow({ extension: 'pg/text@1', count: 'pg/int8@1' }).build()),
    ]);

    // Get organization names for the statistics
    const orgIds = byOrganization.map(item => item.orgId);
    const organizations = await db.orm.public.Organization
      .select('id', 'name')
      .where((row) => row.id.in(orgIds))
      .all();

    const orgMap = new Map(organizations.map(org => [org.id, org.name]));

    // Get top domains (combination of domainName and extension)
    const topDomains = await db.query(db.raw.sql`
      SELECT "domainName", "extension", COUNT(*) AS "count"
      FROM "public"."OrgDomain"
      WHERE "isDeleted" = 0
      GROUP BY "domainName", "extension"
      ORDER BY "count" DESC
      LIMIT 10
    `.returnsRow({ domainName: 'pg/text@1', extension: 'pg/text@1', count: 'pg/int8@1' }).build());

    return {
      total,
      published,
      deleted,
      public: publicDomains,
      private: privateDomains,
      byOrganization: byOrganization.map(item => ({
        orgId: item.orgId,
        count: Number(item.count),
        orgName: orgMap.get(item.orgId),
      })),
      byExtension: byExtension.map(item => ({
        extension: item.extension,
        count: Number(item.count),
      })),
      topDomains: topDomains.map(item => ({
        domainName: item.domainName,
        extension: item.extension,
        count: Number(item.count),
      })),
    };
  }

  /**
   * Bulk update organization domains
   */
  async bulkUpdate(
    where: Prisma.OrgDomainWhereInput,
    data: Prisma.OrgDomainUpdateInput
  ): Promise<{ count: number }> {
    const result = await this.prisma.query('OrgDomain').updateMany({
      where: { ...where, isDeleted: 0 },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });

    return { count: result.count };
  }

  /**
   * Bulk soft delete organization domains
   */
  async bulkDelete(where: Prisma.OrgDomainWhereInput): Promise<{ count: number }> {
    const result = await this.prisma.query('OrgDomain').updateMany({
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
   * Gets published organization domains for a specific organization
   */
  async getPublishedByOrganization(orgId: string): Promise<OrgDomain[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgDomain.where({
      orgId,
      published: true,
      isDeleted: 0,
    })
      .include('org')
      .orderBy((row) => row.domainName.asc())
      .all();
  }

  /**
   * Gets public organization domains
   */
  async getPublicDomains(): Promise<OrgDomain[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.OrgDomain.where({
      isPublic: true,
      published: true,
      isDeleted: 0,
    })
      .include('org')
      .orderBy((row) => row.domainName.asc())
      .all();
  }

  /**
   * Gets all unique extensions used
   */
  async getUniqueExtensions(): Promise<string[]> {
    const db = await this.prisma.getPrisma8();
    const result = await db.orm.public.OrgDomain.where({ isDeleted: 0 })
      .select('extension')
      .orderBy((row) => row.extension.asc())
      .distinctOn('extension')
      .all();
    return result.map((row) => row.extension);
  }

  /**
   * Validates domain data format and organization existence
   */
  async validateDomainData(
    domainName: string,
    extension: string,
    orgId: string
  ): Promise<{ isValid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Basic domain name validation
    const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    if (!domainRegex.test(domainName)) {
      errors.push('Invalid domain name format');
    }

    // Extension validation
    const extensionRegex = /^[a-zA-Z]{2,}$/;
    if (!extensionRegex.test(extension)) {
      errors.push('Invalid extension format (must be at least 2 letters)');
    }

    // Check if organization exists
    const db = await this.prisma.getPrisma8();
    const orgExists =
      (await db.orm.public.Organization.where({ id: orgId, isDeleted: 0 }).first()) ?? null;

    if (!orgExists) {
      errors.push('Organization does not exist');
    }

    // Check for duplicate domain in the same organization
    const existingDomain =
      (await db.orm.public.OrgDomain.where({
        domainName,
        extension,
        orgId,
        isDeleted: 0,
      }).first()) ?? null;

    if (existingDomain) {
      errors.push('Domain already exists for this organization');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Checks if a domain is available (not used by any organization)
   */
  async isDomainAvailable(domainName: string, extension: string): Promise<boolean> {
    const db = await this.prisma.getPrisma8();
    const existing =
      (await db.orm.public.OrgDomain.where({
        domainName,
        extension,
        isDeleted: 0,
      }).first()) ?? null;

    return !existing;
  }

  /**
   * Gets domain suggestions based on a base name
   */
  async getDomainSuggestions(baseName: string, extension: string, limit = 5): Promise<string[]> {
    const suggestions: string[] = [];

    // Try the base name first
    if (await this.isDomainAvailable(baseName, extension)) {
      suggestions.push(`${baseName}.${extension}`);
    }

    // Generate variations
    const variations = [
      `${baseName}app`,
      `${baseName}web`,
      `${baseName}online`,
      `my${baseName}`,
      `${baseName}hq`,
      `${baseName}pro`,
      `${baseName}tech`,
      `${baseName}hub`,
    ];

    for (const variation of variations) {
      if (suggestions.length >= limit) break;
      if (await this.isDomainAvailable(variation, extension)) {
        suggestions.push(`${variation}.${extension}`);
      }
    }

    // Add numbered variations if still not enough
    let counter = 1;
    while (suggestions.length < limit && counter <= 20) {
      const numberedName = `${baseName}${counter}`;
      if (await this.isDomainAvailable(numberedName, extension)) {
        suggestions.push(`${numberedName}.${extension}`);
      }
      counter++;
    }

    return suggestions;
  }
}
