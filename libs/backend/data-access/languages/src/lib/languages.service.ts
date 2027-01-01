import { Language, Prisma } from '@db/prisma';
import { createData, PrismaClientService, readPage, updateRow } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@Injectable()
export class LanguagesService {
  constructor(private readonly prisma: PrismaClientService) {}

  async create(data: Prisma.LanguageCreateInput): Promise<Language> {
    try {
      return await this.prisma.db.orm.public.Language.create(createData('Language', data));
    } catch (error) {
      throw new Error(`Failed to create language: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async findAll(params: {
    skip?: number;
    take?: number;
    where?: Prisma.LanguageWhereInput;
    orderBy?: Prisma.LanguageOrderByWithRelationInput;
  }): Promise<Language[]> {
    try {
      const { skip, take, where, orderBy } = params;
      return await readPage(this.prisma.db, 'Language', {
        skip,
        take,
        where,
        orderBy: orderBy || { name: 'asc' },
      }, (query) => query.all());
    } catch (error) {
      throw new Error(`Failed to fetch languages: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async findOne(id: number): Promise<Language> {
    try {
      const db = this.prisma.db;
      const language = await db.orm.public.Language.where({ id }).first();

      if (!language) {
        throw new Error(`Language with ID ${id} not found`);
      }

      return language;
    } catch (error) {
      throw new Error(`Failed to fetch language: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async update(id: number, data: Prisma.LanguageUpdateInput): Promise<Language> {
    try {
      return await updateRow(this.prisma.db, 'Language', { id }, data,
        (query, values) => query.updateFirst(values),
        `Language with ID ${id} not found`,
      );
    } catch (error) {
      throw new Error(`Failed to update language: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async remove(id: number): Promise<Language> {
    try {
      const db = this.prisma.db;
      const language = await db.orm.public.Language.where({ id }).deleteFirst();
      if (!language) {
        throw new Error(`Failed to fetch language: Language with ID ${id} not found`);
      }
      return language;
    } catch (error) {
      throw new Error(`Failed to delete language: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async findByCode(code: string): Promise<Language | null> {
    try {
      const db = this.prisma.db;
      return (await db.orm.public.Language.where({ code }).first()) ?? null;
    } catch (error) {
      throw new Error(`Failed to fetch language by code: ${getErrorMessage(error)}`, { cause: error });
    }
  }
}
