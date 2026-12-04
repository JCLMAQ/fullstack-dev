import { AppEmailDomain, Prisma } from '@db/prisma';
import { atOrAfterCursor, createScalarFilters, integerUpdateValue, PrismaClientService, scalarUpdateValue } from '@db/prisma-client';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, orderByField } from '@prisma/orm-postgres/orm-client';


const { field: domainField, filters: domainFilters } = createScalarFilters({
  id: 'number', isDeleted: 'number',
  domain: 'string',
  createdAt: 'date', updatedAt: 'date', isDeletedDT: 'date',
  allowed: 'boolean', published: 'boolean', isPublic: 'boolean',
});

type DomainField = ReturnType<typeof domainField>;
type DomainOrder = { field: DomainField; direction: 'asc' | 'desc'; nulls: 'first' | 'last' };

function normalizeUpdate(data: Prisma.AppEmailDomainUpdateInput) {
  const createdAt = scalarUpdateValue<Date | string>(data.createdAt);
  const isDeletedDT = scalarUpdateValue<Date | string | null>(data.isDeletedDT);
  return {
    domain: scalarUpdateValue<string>(data.domain),
    allowed: scalarUpdateValue<boolean>(data.allowed),
    published: scalarUpdateValue<boolean>(data.published),
    isPublic: scalarUpdateValue<boolean>(data.isPublic),
    isDeleted: integerUpdateValue(data.isDeleted, 0),
    createdAt: typeof createdAt === 'string' ? new Date(createdAt) : createdAt,
    isDeletedDT: typeof isDeletedDT === 'string' ? new Date(isDeletedDT) : isDeletedDT,
    updatedAt: new Date(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  return ('code' in error && error.code === 'P2002') ||
    ('sqlState' in error && error.sqlState === '23505') ||
    ('cause' in error && error.cause !== error && isUniqueViolation(error.cause));
}

function normalizeCreate(data: Prisma.AppEmailDomainCreateInput) {
  const { createdAt, updatedAt, isDeletedDT, ...values } = data;
  return {
    ...values,
    createdAt: typeof createdAt === 'string' ? new Date(createdAt) : createdAt,
    updatedAt: typeof updatedAt === 'string' ? new Date(updatedAt) : updatedAt,
    isDeletedDT: typeof isDeletedDT === 'string' ? new Date(isDeletedDT) : isDeletedDT,
  };
}

export interface AppEmailDomainWithStats {
  id: number;
  domain: string;
  allowed: boolean;
  published: boolean;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AppEmailDomainStatistics {
  total: number;
  allowed: number;
  blocked: number;
  published: number;
  public: number;
  deleted: number;
  byDomainExtension: Array<{
    extension: string;
    count: number;
    allowedCount: number;
    blockedCount: number;
  }>;
  recentActivity: Array<{
    date: string;
    added: number;
    modified: number;
  }>;
}

@Injectable()
export class AppEmailDomainsService {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaClientService
  ) {}

  /**
   * Verify within the db and ageter from the .env file if email domain verification is enabled
   * and if the domain is accepted
  */

  async findOneUnique(where: { id: number } | { domain: string }): Promise<AppEmailDomain | null> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.AppEmailDomain.where(where).first();
  }

  async isEmailDomainAccepted(domain: string): Promise<boolean> {
    // Verify the domain for the email is an accepted one
    let isAccepted = false;
    const result= await this.findOneUnique({domain: domain})
    if(result === null) {
      // Look within the .env file
      isAccepted = (this.configService.get<string>("EMAIL_ALLOWED_DOMAIN") === domain);
      return isAccepted
    }
    const finalAccepted = !result?.allowed ? false : true;
  return finalAccepted;
  }


  /**
   * Create a new app email domain
   */
  async create(createAppEmailDomainDto: Prisma.AppEmailDomainCreateInput): Promise<AppEmailDomain> {
    try {
      // Validate domain format
      if (!this.isValidDomain(createAppEmailDomainDto.domain)) {
        throw new BadRequestException('Invalid domain format');
      }

      const db = await this.prisma.getPrisma8();
      return await db.orm.public.AppEmailDomain.create(normalizeCreate(createAppEmailDomainDto));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Domain already exists');
      }
      throw error;
    }
  }

  /**
   * Create multiple app email domains
   */
  async createMany(createAppEmailDomainsDto: Prisma.AppEmailDomainCreateInput[]): Promise<{ count: number }> {
    // Validate all domains
    for (const domain of createAppEmailDomainsDto) {
      if (!this.isValidDomain(domain.domain)) {
        throw new BadRequestException(`Invalid domain format: ${domain.domain}`);
      }
    }

    const db = await this.prisma.getPrisma8();
    const count = await db.orm.public.AppEmailDomain.createAndCount(
      createAppEmailDomainsDto.map(normalizeCreate),
      { onConflict: 'skip' },
    );
    return { count };
  }

  /**
   * Find all app email domains with optional filtering and pagination
   */
  async findAll(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.AppEmailDomainWhereUniqueInput;
    where?: Prisma.AppEmailDomainWhereInput;
    orderBy?: Prisma.AppEmailDomainOrderByWithRelationInput;
    includeDeleted?: boolean;
  } = {}): Promise<AppEmailDomain[]> {
    const { skip, take, cursor, where, orderBy, includeDeleted = false } = params;
    const db = await this.prisma.getPrisma8();
    const collection = db.orm.public.AppEmailDomain;
    let domains = collection.where((row) => and(...domainFilters(row, {
      ...where,
      ...(includeDeleted ? {} : { isDeleted: 0 }),
    })));

    const reverse = take !== undefined && take < 0;
    const order: DomainOrder[] = Object.entries(orderBy ?? { createdAt: 'desc' }).map(([name, value]) => {
      const field = domainField(name);
      const direction = typeof value === 'string' ? value : value.sort;
      if (direction !== 'asc' && direction !== 'desc') {
        throw new BadRequestException(`Invalid domain sort order for ${field}`);
      }
      const nulls = (typeof value === 'string' ? undefined : value.nulls) ??
        (direction === 'asc' ? 'last' : 'first');
      return reverse
        ? { field, direction: direction === 'asc' ? 'desc' : 'asc', nulls: nulls === 'first' ? 'last' : 'first' }
        : { field, direction, nulls };
    });

    if (cursor) {
      const anchor = await collection.where((row) => and(...domainFilters(row, cursor))).first();
      if (!anchor) return [];
      domains = domains.where((row) => atOrAfterCursor(row, anchor, order));
    }

    for (const { field, direction, nulls } of order) {
      if (field === 'published' || field === 'isPublic' || field === 'allowed') {
        domains = domains.orderBy((row, { fns }) => {
          const value = fns.raw`CAST(${row[field]} AS integer)`.returns('pg/int4@1');
          return direction === 'asc' ? value.asc() : value.desc();
        });
      } else if (field === 'isDeletedDT') {
        domains = domains.orderBy((row) => direction === 'asc'
          ? row.isDeletedDT.asc({ nulls })
          : row.isDeletedDT.desc({ nulls }));
      } else {
        domains = domains.orderBy(orderByField(collection, field, direction, [
          'id', 'createdAt', 'updatedAt', 'isDeleted', 'domain',
        ]));
      }
    }

    if (skip !== undefined) domains = domains.offset(skip);
    if (take !== undefined) domains = domains.limit(Math.abs(take));
    const result = await domains.all();
    return reverse ? result.reverse() : result;
  }

  /**
   * Find app email domains by domain pattern
   */
  async findByDomainPattern(pattern: string, includeDeleted = false): Promise<AppEmailDomain[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.AppEmailDomain
      .where(includeDeleted ? {} : { isDeleted: 0 })
      .where((row) => row.domain.ilike(`%${pattern}%`))
      .orderBy((row) => row.domain.asc())
      .all();
  }

  /**
   * Find allowed domains only
   */
  async findAllowed(includeDeleted = false): Promise<AppEmailDomain[]> {
    return this.findByStatus({ allowed: true }, includeDeleted);
  }

  /**
   * Find blocked domains only
   */
  async findBlocked(includeDeleted = false): Promise<AppEmailDomain[]> {
    return this.findByStatus({ allowed: false }, includeDeleted);
  }

  /**
   * Find published domains
   */
  async findPublished(includeDeleted = false): Promise<AppEmailDomain[]> {
    return this.findByStatus({ published: true }, includeDeleted);
  }

  private async findByStatus(
    status: { allowed: boolean } | { published: boolean },
    includeDeleted: boolean,
  ): Promise<AppEmailDomain[]> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.AppEmailDomain
      .where({ ...status, ...(includeDeleted ? {} : { isDeleted: 0 }) })
      .orderBy((row) => row.domain.asc())
      .all();
  }

  /**
   * Find public domains
   */
  async findPublic(): Promise<AppEmailDomain[]> {
    const db = await this.prisma.getPrisma8();
    return await db.orm.public.AppEmailDomain.where({
      isPublic: true,
      published: true,
      isDeleted: 0,
    })
      .orderBy((row) => row.domain.asc())
      .all();
  }

  /**
   * Get unique domain extensions
   */
  async getUniqueExtensions(): Promise<string[]> {
    const db = await this.prisma.getPrisma8();
    const domains = await db.orm.public.AppEmailDomain.where({ isDeleted: 0 })
      .select('domain')
      .all();

    const extensions = new Set<string>();
    domains.forEach(({ domain }) => {
      const parts = domain.split('.');
      if (parts.length > 1) {
        extensions.add(parts[parts.length - 1]);
      }
    });

    return Array.from(extensions).sort();
  }

  /**
   * Check if domain is allowed
   */
  async isDomainAllowed(domain: string): Promise<boolean> {
    const db = await this.prisma.getPrisma8();
    const result =
      (await db.orm.public.AppEmailDomain.where({
        domain: domain.toLowerCase(),
        isDeleted: 0,
      })
        .select('allowed')
        .first()) ?? null;

    return result?.allowed ?? false;
  }

  /**
   * Check if domain exists
   */
  async domainExists(domain: string): Promise<boolean> {
    const db = await this.prisma.getPrisma8();
    const count = await (
      await db.orm.public.AppEmailDomain.where({
        domain: domain.toLowerCase(),
        isDeleted: 0,
      }).aggregate((row) => ({ total: row.count() }))
    ).total;

    return count > 0;
  }

  /**
   * Get app email domain statistics
   */
  async getStatistics(): Promise<AppEmailDomainStatistics> {
    const db = await this.prisma.getPrisma8();
    const [total, allowed, blocked, published, publicCount, deleted, domains] =
      await Promise.all([
        db.orm.public.AppEmailDomain.where({ isDeleted: 0 })
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.orm.public.AppEmailDomain.where({ allowed: true, isDeleted: 0 })
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.orm.public.AppEmailDomain.where({ allowed: false, isDeleted: 0 })
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.orm.public.AppEmailDomain.where({ published: true, isDeleted: 0 })
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.orm.public.AppEmailDomain.where({ isPublic: true, isDeleted: 0 })
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.orm.public.AppEmailDomain
          .where((row) => row.isDeleted.gt(0))
          .aggregate((row) => ({ total: row.count() }))
          .then(({ total }) => total),
        db.orm.public.AppEmailDomain.where({ isDeleted: 0 })
          .select('domain', 'allowed', 'createdAt', 'updatedAt')
          .all(),
      ]);

    // Group by domain extension
    const extensionStats = new Map<string, { count: number; allowedCount: number; blockedCount: number }>();

    domains.forEach(({ domain, allowed }) => {
      const parts = domain.split('.');
      const extension = parts.length > 1 ? parts[parts.length - 1] : 'unknown';

      const current = extensionStats.get(extension) || { count: 0, allowedCount: 0, blockedCount: 0 };
      current.count++;
      if (allowed) {
        current.allowedCount++;
      } else {
        current.blockedCount++;
      }
      extensionStats.set(extension, current);
    });

    // Calculate recent activity (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentActivity = new Map<string, { added: number; modified: number }>();

    domains.forEach(({ createdAt, updatedAt }) => {
      const createdDate = createdAt.toISOString().split('T')[0];
      const updatedDate = updatedAt.toISOString().split('T')[0];

      if (createdAt >= sevenDaysAgo) {
        const current = recentActivity.get(createdDate) || { added: 0, modified: 0 };
        current.added++;
        recentActivity.set(createdDate, current);
      }

      if (updatedAt >= sevenDaysAgo && createdDate !== updatedDate) {
        const current = recentActivity.get(updatedDate) || { added: 0, modified: 0 };
        current.modified++;
        recentActivity.set(updatedDate, current);
      }
    });

    return {
      total,
      allowed,
      blocked,
      published,
      public: publicCount,
      deleted,
      byDomainExtension: Array.from(extensionStats.entries()).map(([extension, stats]) => ({
        extension,
        ...stats,
      })),
      recentActivity: Array.from(recentActivity.entries()).map(([date, stats]) => ({
        date,
        ...stats,
      })),
    };
  }

  /**
   * Count app email domains with optional filtering
   */
  async count(where?: Prisma.AppEmailDomainWhereInput, includeDeleted = false): Promise<number> {
    const db = await this.prisma.getPrisma8();
    const { total } = await db.orm.public.AppEmailDomain
      .where((row) => and(...domainFilters(row, {
        ...where,
        ...(includeDeleted ? {} : { isDeleted: 0 }),
      }))).aggregate((row) => ({ total: row.count() }));
    return total;
  }

  /**
   * Find one app email domain by ID
   */
  async findOne(id: number, includeDeleted = false): Promise<AppEmailDomain | null> {
    const db = await this.prisma.getPrisma8();
    return db.orm.public.AppEmailDomain.where({
      id,
      ...(includeDeleted ? {} : { isDeleted: 0 }),
    }).first();
  }

  /**
   * Find one app email domain by ID or throw
   */
  async findOneOrThrow(id: number, includeDeleted = false): Promise<AppEmailDomain> {
    const appEmailDomain = await this.findOne(id, includeDeleted);
    if (!appEmailDomain) {
      throw new NotFoundException(`App email domain with ID ${id} not found`);
    }
    return appEmailDomain;
  }

  /**
   * Find app email domain by domain
   */
  async findByDomain(domain: string, includeDeleted = false): Promise<AppEmailDomain | null> {
    const db = await this.prisma.getPrisma8();
    return (await db.orm.public.AppEmailDomain
      .where({
        domain: domain.toLowerCase(),
        ...(includeDeleted ? {} : { isDeleted: 0 }),
      })
      .first()) ?? null;
  }

  /**
   * Update an app email domain
   */
  async update(id: number, updateAppEmailDomainDto: Prisma.AppEmailDomainUpdateInput): Promise<AppEmailDomain> {
    const domain = scalarUpdateValue<string>(updateAppEmailDomainDto.domain);
    if (domain && !this.isValidDomain(domain)) {
      throw new BadRequestException('Invalid domain format');
    }

    try {
      const db = await this.prisma.getPrisma8();
      const updated = await db.orm.public.AppEmailDomain.where({ id, isDeleted: 0 })
        .update(normalizeUpdate(updateAppEmailDomainDto));
      if (!updated) throw new NotFoundException(`App email domain with ID ${id} not found`);
      return updated;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Domain already exists');
      }
      throw error;
    }
  }

  /**
   * Bulk update app email domains
   */
  async bulkUpdate(
    where: Prisma.AppEmailDomainWhereInput,
    data: Prisma.AppEmailDomainUpdateInput
  ): Promise<{ count: number }> {
    const db = await this.prisma.getPrisma8();
    const filter = { ...where, isDeleted: 0 };
    const count = await db.orm.public.AppEmailDomain
      .where((row) => and(...domainFilters(row, filter)))
      .updateAndCount(normalizeUpdate(data));
    return { count };
  }

  /**
   * Bulk allow domains
   */
  async bulkAllow(where: Prisma.AppEmailDomainWhereInput): Promise<{ count: number }> {
    return await this.bulkUpdate(where, { allowed: true });
  }

  /**
   * Bulk block domains
   */
  async bulkBlock(where: Prisma.AppEmailDomainWhereInput): Promise<{ count: number }> {
    return await this.bulkUpdate(where, { allowed: false });
  }

  /**
   * Toggle allowed status
   */
  async toggleAllowed(id: number): Promise<AppEmailDomain> {
    const domain = await this.findOneOrThrow(id);
    return await this.update(id, { allowed: !domain.allowed });
  }

  /**
   * Toggle published status
   */
  async togglePublished(id: number): Promise<AppEmailDomain> {
    const domain = await this.findOneOrThrow(id);
    return await this.update(id, { published: !domain.published });
  }

  /**
   * Toggle public visibility
   */
  async togglePublic(id: number): Promise<AppEmailDomain> {
    const domain = await this.findOneOrThrow(id);
    return await this.update(id, { isPublic: !domain.isPublic });
  }

  /**
   * Soft delete an app email domain
   */
  async remove(id: number): Promise<AppEmailDomain> {
    const db = await this.prisma.getPrisma8();
    const removed = await db.orm.public.AppEmailDomain.where({ id, isDeleted: 0 })
      .update({ isDeleted: 1, isDeletedDT: new Date(), updatedAt: new Date() });
    if (!removed) throw new NotFoundException(`App email domain with ID ${id} not found`);
    return removed;
  }

  /**
   * Restore a soft-deleted app email domain
   */
  async restore(id: number): Promise<AppEmailDomain> {
    const domain = await this.findOne(id, true);
    if (!domain) {
      throw new NotFoundException(`App email domain with ID ${id} not found`);
    }

    if (domain.isDeleted === 0) {
      throw new BadRequestException('App email domain is not deleted');
    }

    const db = await this.prisma.getPrisma8();
    const restored = await db.orm.public.AppEmailDomain.where({ id, isDeleted: domain.isDeleted })
      .update({ isDeleted: 0, isDeletedDT: null, updatedAt: new Date() });
    if (!restored) throw new NotFoundException(`App email domain with ID ${id} not found`);
    return restored;
  }

  /**
   * Permanently delete an app email domain
   */
  async hardDelete(id: number): Promise<void> {
    const db = await this.prisma.getPrisma8();
    const deleted = await db.orm.public.AppEmailDomain.where({ id }).delete();
    if (!deleted) throw new NotFoundException(`App email domain with ID ${id} not found`);
  }

  /**
   * Bulk soft delete app email domains
   */
  async bulkDelete(where: Prisma.AppEmailDomainWhereInput): Promise<{ count: number }> {
    return this.bulkUpdate(where, { isDeleted: 1, isDeletedDT: new Date() });
  }

  /**
   * Validate domain format
   */
  private isValidDomain(domain: string): boolean {
    const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    return domainRegex.test(domain) && domain.length <= 253;
  }

  /**
   * Validate domain data
   */
  async validateDomainData(domain: string): Promise<{
    isValid: boolean;
    exists: boolean;
    isAllowed?: boolean;
    errors: string[];
  }> {
    const errors: string[] = [];
    let isValid = true;

    // Check domain format
    if (!this.isValidDomain(domain)) {
      errors.push('Invalid domain format');
      isValid = false;
    }

    // Check if domain exists
    const exists = await this.domainExists(domain);
    const isAllowed = exists ? await this.isDomainAllowed(domain) : undefined;

    return {
      isValid,
      exists,
      isAllowed,
      errors,
    };
  }

  /**
   * Suggest domain alternatives
   */
  async suggestAlternatives(baseDomain: string, limit = 5): Promise<string[]> {
    const suggestions: string[] = [];
    const parts = baseDomain.split('.');

    if (parts.length < 2) return suggestions;

    const [name, ...extensions] = parts;
    const commonExtensions = ['com', 'org', 'net', 'edu', 'gov', 'mil', 'int'];

    // Try different extensions
    for (const ext of commonExtensions) {
      if (suggestions.length >= limit) break;

      const suggestion = `${name}.${ext}`;
      if (suggestion !== baseDomain && !(await this.domainExists(suggestion))) {
        suggestions.push(suggestion);
      }
    }

    // Try with numbers
    for (let i = 1; i <= 3 && suggestions.length < limit; i++) {
      const suggestion = `${name}${i}.${extensions.join('.')}`;
      if (!(await this.domainExists(suggestion))) {
        suggestions.push(suggestion);
      }
    }

    return suggestions;
  }
}
