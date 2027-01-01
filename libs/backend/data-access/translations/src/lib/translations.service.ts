import { Prisma, Translation } from '@db/prisma';
import { createData, PrismaClientService, readPage, updateRow } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@Injectable()
export class TranslationsService {
  constructor(private readonly prisma: PrismaClientService) {}

  async create(data: Prisma.TranslationCreateInput): Promise<Translation> {
    try {
      return await this.prisma.db.orm.public.Translation
        .include('language')
        .include('word')
        .create(createData('Translation', data));
    } catch (error) {
      throw new Error(`Failed to create translation: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async findAll(params: {
    skip?: number;
    take?: number;
    where?: Prisma.TranslationWhereInput;
    orderBy?: Prisma.TranslationOrderByWithRelationInput;
  }): Promise<Translation[]> {
    try {
      const { skip, take, where, orderBy } = params;
      return await readPage(this.prisma.db, 'Translation', {
        skip,
        take,
        where,
        orderBy: orderBy || { id: 'desc' },
      }, (query) => query.include('language').include('word').all());
    } catch (error) {
      throw new Error(`Failed to fetch translations: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async findOne(id: number): Promise<Translation> {
    try {
      const db = this.prisma.db;
      const translation =
        (await db.orm.public.Translation.where({ id })
          .include('language')
          .include('word')
          .first()) ?? null;

      if (!translation) {
        throw new Error(`Translation with ID ${id} not found`);
      }

      return translation;
    } catch (error) {
      throw new Error(`Failed to fetch translation: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async update(id: number, data: Prisma.TranslationUpdateInput): Promise<Translation> {
    try {
      return await updateRow(this.prisma.db, 'Translation', { id }, data,
        (query, values) => query
          .include('language')
          .include('word')
          .updateFirst(values),
        `Translation with ID ${id} not found`,
      );
    } catch (error) {
      throw new Error(`Failed to update translation: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async remove(id: number): Promise<Translation> {
    try {
      const db = this.prisma.db;
      const deleted = await db.orm.public.Translation.where({ id })
        .include('language')
        .include('word')
        .deleteFirst();
      if (!deleted) throw new Error(`Translation with ID ${id} not found`);
      return deleted;
    } catch (error) {
      throw new Error(`Failed to delete translation: ${getErrorMessage(error)}`, { cause: error });
    }
  }
}
