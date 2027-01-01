import { ConfigParam, Prisma } from '@db/prisma';
import { atOrAfterCursor, createScalarFilters, integerUpdateValue, PrismaClientService, scalarUpdateValue, toDate } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';
import { and, orderByField } from '@prisma/orm-postgres/orm-client';

const { field: configField, filters: configFilters } = createScalarFilters({
  id: 'number', isDeleted: 'number',
  name: 'string', value: 'string', utility: 'string',
  createdAt: 'date', updatedAt: 'date', isDeletedDT: 'date',
  published: 'boolean', isPublic: 'boolean',
});

// Helper function for type-safe error handling
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@Injectable()
export class ConfigParamsService {
  constructor(private readonly prisma: PrismaClientService) {}

  // Create a new config parameter
  async create(data: Prisma.ConfigParamCreateInput): Promise<ConfigParam> {
    try {
      const db = this.prisma.db;
      const { createdAt, updatedAt, isDeletedDT, ...fields } = data;
      return await db.orm.public.ConfigParam.create({
        ...fields,
        createdAt: typeof createdAt === 'string' ? new Date(createdAt) : createdAt,
        updatedAt: typeof updatedAt === 'string' ? new Date(updatedAt) : updatedAt,
        isDeletedDT: typeof isDeletedDT === 'string' ? new Date(isDeletedDT) : isDeletedDT,
      });
    } catch (error) {
      throw new Error(`Failed to create config parameter: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find all config parameters with optional filtering and pagination
  async findAll(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.ConfigParamWhereUniqueInput;
    where?: Prisma.ConfigParamWhereInput;
    orderBy?: Prisma.ConfigParamOrderByWithRelationInput;
    includeDeleted?: boolean;
  }): Promise<ConfigParam[]> {
    try {
      const { skip, take, cursor, where, orderBy, includeDeleted = false } = params;
      const db = this.prisma.db;
      const collection = db.orm.public.ConfigParam;
      let parameters = collection.where((row) => and(...configFilters(row, {
        ...where,
        ...(includeDeleted ? {} : { isDeleted: 0 }),
      })));

      const reverse = take !== undefined && take < 0;
      const order = Object.entries(orderBy ?? { createdAt: 'desc' }).map(([name, value]): {
        field: ReturnType<typeof configField>; direction: 'asc' | 'desc'; nulls: 'first' | 'last';
      } => {
        const field = configField(name);
        const direction = typeof value === 'string' ? value : value.sort;
        if (direction !== 'asc' && direction !== 'desc') {
          throw new Error(`Invalid config parameter sort order for ${field}`);
        }
        const nulls = (typeof value === 'string' ? undefined : value.nulls) ??
          (direction === 'asc' ? 'last' : 'first');
        return reverse
          ? { field, direction: direction === 'asc' ? 'desc' : 'asc', nulls: nulls === 'first' ? 'last' : 'first' }
          : { field, direction, nulls };
      });

      if (cursor) {
        const anchor = await collection.where((row) => and(...configFilters(row, cursor))).first();
        if (!anchor) return [];
        parameters = parameters.where((row) => atOrAfterCursor(row, anchor, order));
      }

      for (const { field, direction, nulls } of order) {
        if (field === 'published' || field === 'isPublic') {
          parameters = parameters.orderBy((row, { fns }) => {
            const value = fns.raw`CAST(${row[field]} AS integer)`.returns('pg/int4@1');
            return direction === 'asc' ? value.asc() : value.desc();
          });
        } else if (field === 'isDeletedDT') {
          parameters = parameters.orderBy((row) => direction === 'asc'
            ? row.isDeletedDT.asc({ nulls })
            : row.isDeletedDT.desc({ nulls }));
        } else {
          parameters = parameters.orderBy(orderByField(collection, field, direction, [
            'id', 'createdAt', 'updatedAt', 'isDeleted', 'name', 'value', 'utility',
          ]));
        }
      }

      if (skip !== undefined) parameters = parameters.offset(skip);
      if (take !== undefined) parameters = parameters.limit(Math.abs(take));
      const result = await parameters.all();
      return reverse ? result.reverse() : result;
    } catch (error) {
      throw new Error(`Failed to fetch config parameters: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find a config parameter by ID
  async findOne(id: number, includeDeleted = false): Promise<ConfigParam | null> {
    try {
      const db = this.prisma.db;
      const parameter = await db.orm.public.ConfigParam
        .where({ id, ...(includeDeleted ? {} : { isDeleted: 0 }) })
        .first();
      return parameter ?? null;
    } catch (error) {
      throw new Error(`Failed to fetch config parameter: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find a config parameter by name (unique field)
  async findByName(name: string, includeDeleted = false): Promise<ConfigParam | null> {
    try {
      const db = this.prisma.db;
      const parameter = await db.orm.public.ConfigParam
        .where({ name, ...(includeDeleted ? {} : { isDeleted: 0 }) })
        .first();
      return parameter ?? null;
    } catch (error) {
      throw new Error(`Failed to fetch config parameter by name: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Update a config parameter
  async update(id: number, data: Prisma.ConfigParamUpdateInput): Promise<ConfigParam> {
    try {
      const db = this.prisma.db;
      const updated = await db.orm.public.ConfigParam.where({ id, isDeleted: 0 }).updateFirst({
        name: scalarUpdateValue<string>(data.name),
        value: scalarUpdateValue<string>(data.value),
        utility: scalarUpdateValue<string>(data.utility),
        published: scalarUpdateValue<boolean>(data.published),
        isPublic: scalarUpdateValue<boolean>(data.isPublic),
        isDeleted: integerUpdateValue(data.isDeleted, 0),
        isDeletedDT: toDate(scalarUpdateValue<Date | string | null>(data.isDeletedDT)),
        createdAt: toDate(scalarUpdateValue<Date | string>(data.createdAt)) ?? undefined,
        updatedAt: new Date(),
      });
      if (!updated) throw new Error('Config parameter not found or is deleted');
      return updated;
    } catch (error) {
      throw new Error(`Failed to update config parameter: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Soft delete a config parameter
  async remove(id: number): Promise<ConfigParam> {
    try {
      const db = this.prisma.db;
      const timestamp = new Date();
      const parameter = await db.orm.public.ConfigParam
        .where({ id, isDeleted: 0 })
        .updateFirst({ isDeleted: 1, isDeletedDT: timestamp, updatedAt: timestamp });
      if (!parameter) {
        throw new Error('Config parameter not found or already deleted');
      }
      return parameter;
    } catch (error) {
      throw new Error(`Failed to delete config parameter: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Hard delete a config parameter (permanent removal)
  async hardDelete(id: number): Promise<ConfigParam> {
    try {
      const db = this.prisma.db;
      const parameter = await db.orm.public.ConfigParam.where({ id }).deleteFirst();
      if (!parameter) {
        throw new Error('Config parameter not found');
      }
      return parameter;
    } catch (error) {
      throw new Error(`Failed to permanently delete config parameter: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Restore a soft deleted config parameter
  async restore(id: number): Promise<ConfigParam> {
    try {
      const existing = await this.findOne(id, true);
      if (!existing) {
        throw new Error('Config parameter not found');
      }

      if (existing.isDeleted === 0) {
        throw new Error('Config parameter is not deleted');
      }

      const db = this.prisma.db;
      const parameter = await db.orm.public.ConfigParam
        .where({ id, isDeleted: existing.isDeleted })
        .updateFirst({ isDeleted: 0, isDeletedDT: null, updatedAt: new Date() });
      if (!parameter) {
        throw new Error('Config parameter no longer has the expected deletion status');
      }
      return parameter;
    } catch (error) {
      throw new Error(`Failed to restore config parameter: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get parameter value by name (convenience method)
  async getValue(name: string): Promise<string | null> {
    try {
      const param = await this.findByName(name);
      return param?.value || null;
    } catch (error) {
      throw new Error(`Failed to get parameter value: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Set parameter value by name (convenience method)
  async setValue(name: string, value: string, utility = ''): Promise<ConfigParam> {
    try {
      const existing = await this.findByName(name);

      if (existing) {
        return await this.update(existing.id, { value, utility });
      } else {
        return await this.create({ name, value, utility });
      }
    } catch (error) {
      throw new Error(`Failed to set parameter value: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find published config parameters
  async findPublished(): Promise<ConfigParam[]> {
    try {
      return await this.findAll({
        where: { published: true },
      });
    } catch (error) {
      throw new Error(`Failed to fetch published config parameters: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Find public config parameters
  async findPublic(): Promise<ConfigParam[]> {
    try {
      return await this.findAll({
        where: { isPublic: true },
      });
    } catch (error) {
      throw new Error(`Failed to fetch public config parameters: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Search config parameters by name or utility
  async search(query: string): Promise<ConfigParam[]> {
    try {
      return await this.findAll({
        where: {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { utility: { contains: query, mode: 'insensitive' } },
          ],
        },
      });
    } catch (error) {
      throw new Error(`Failed to search config parameters: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get config parameters by utility
  async findByUtility(utility: string): Promise<ConfigParam[]> {
    try {
      return await this.findAll({
        where: { utility },
      });
    } catch (error) {
      throw new Error(`Failed to fetch config parameters by utility: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Toggle published status
  async togglePublished(id: number): Promise<ConfigParam> {
    try {
      const existing = await this.findOne(id);
      if (!existing) {
        throw new Error('Config parameter not found');
      }

      return await this.update(id, {
        published: !existing.published,
      });
    } catch (error) {
      throw new Error(`Failed to toggle published status: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Toggle public status
  async togglePublic(id: number): Promise<ConfigParam> {
    try {
      const existing = await this.findOne(id);
      if (!existing) {
        throw new Error('Config parameter not found');
      }

      return await this.update(id, {
        isPublic: !existing.isPublic,
      });
    } catch (error) {
      throw new Error(`Failed to toggle public status: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get config parameters statistics
  async getStats(): Promise<{
    total: number;
    published: number;
    public: number;
    deleted: number;
    utilities: { utility: string; count: number }[];
  }> {
    try {
      const db = this.prisma.db;
      const totalsQuery = db.raw.sql`
        SELECT
          COUNT(*) FILTER (WHERE "isDeleted" = 0) AS total,
          COUNT(*) FILTER (WHERE "isDeleted" = 0 AND published) AS published,
          COUNT(*) FILTER (WHERE "isDeleted" = 0 AND "isPublic") AS "public",
          COUNT(*) FILTER (WHERE "isDeleted" = 1) AS deleted
        FROM "public"."ConfigParam"
      `.returnsRow({ total: 'pg/int8@1', published: 'pg/int8@1', public: 'pg/int8@1', deleted: 'pg/int8@1' }).build();
      const utilitiesQuery = db.raw.sql`
        SELECT utility, COUNT(*) AS count
        FROM "public"."ConfigParam"
        WHERE "isDeleted" = 0
        GROUP BY utility
        ORDER BY count DESC
      `.returnsRow({ utility: 'pg/text@1', count: 'pg/int8@1' }).build();
      const [[totals], utilities] = await Promise.all([db.query(totalsQuery), db.query(utilitiesQuery)]);

      return {
        total: Number(totals.total),
        published: Number(totals.published),
        public: Number(totals.public),
        deleted: Number(totals.deleted),
        utilities: utilities.map(({ utility, count }) => ({ utility, count: Number(count) })),
      };
    } catch (error) {
      throw new Error(`Failed to get config parameters statistics: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Bulk update config parameters
  async bulkUpdate(updates: { id: number; data: Prisma.ConfigParamUpdateInput }[]): Promise<ConfigParam[]> {
    try {
      const results = await Promise.all(
        updates.map(({ id, data }) => this.update(id, data))
      );
      return results;
    } catch (error) {
      throw new Error(`Failed to bulk update config parameters: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  // Get config parameters as key-value pairs
  async getAsKeyValuePairs(utility?: string): Promise<Record<string, string>> {
    try {
      const where: Prisma.ConfigParamWhereInput = {};
      if (utility) {
        where.utility = utility;
      }

      const params = await this.findAll({ where });

      return params.reduce((acc, param) => {
        acc[param.name] = param.value;
        return acc;
      }, {} as Record<string, string>);
    } catch (error) {
      throw new Error(`Failed to get config parameters as key-value pairs: ${getErrorMessage(error)}`, { cause: error });
    }
  }
}
