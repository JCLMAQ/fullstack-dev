import { Prisma, Word } from '@db/prisma';
import { createData, PrismaClientService, readPage, updateRow } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

@Injectable()
export class WordsService {
  constructor(private readonly prisma: PrismaClientService) {}

  async create(data: Prisma.WordCreateInput): Promise<Word> {
    try {
      return await this.prisma.db.orm.public.Word
        .include('translations', (relation) => relation.include('language'))
        .create(createData('Word', data));
    } catch (error) {
      throw new Error(`Failed to create word: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async findAll(params: {
    skip?: number;
    take?: number;
    where?: Prisma.WordWhereInput;
    orderBy?: Prisma.WordOrderByWithRelationInput;
  }): Promise<Word[]> {
    try {
      const { skip, take, where, orderBy } = params;
      return await readPage(this.prisma.db, 'Word', {
        skip,
        take,
        where,
        orderBy: orderBy || { createdAt: 'desc' },
      }, (query) => query.include('translations', (rows) => rows.include('language')).all());
    } catch (error) {
      throw new Error(`Failed to fetch words: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async findOne(id: number): Promise<Word> {
    try {
      const db = this.prisma.db;
      const word =
        (await db.orm.public.Word.where({ id })
          .include('translations', (relation) => relation.include('language'))
          .first()) ?? null;

      if (!word) {
        throw new Error(`Word with ID ${id} not found`);
      }

      return word;
    } catch (error) {
      throw new Error(`Failed to fetch word: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async findBySlug(slug: string): Promise<Word | null> {
    try {
      const db = this.prisma.db;
      return (
        (await db.orm.public.Word.where({ slug })
          .include('translations', (relation) => relation.include('language'))
          .first()) ?? null
      );
    } catch (error) {
      throw new Error(`Failed to fetch word by slug: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async update(id: number, data: Prisma.WordUpdateInput): Promise<Word> {
    try {
      return await updateRow(this.prisma.db, 'Word', { id }, data,
        (query, values) => query
          .include('translations', (rows) => rows.include('language'))
          .updateFirst(values),
        `Word with ID ${id} not found`,
      );
    } catch (error) {
      throw new Error(`Failed to update word: ${getErrorMessage(error)}`, { cause: error });
    }
  }

  async remove(id: number): Promise<Word> {
    try {
      const db = this.prisma.db;
      const deleted = await db.orm.public.Word.where({ id })
        .include('translations', (rows) => rows.include('language'))
        .deleteFirst();
      if (!deleted) throw new Error(`Word with ID ${id} not found`);
      return deleted;
    } catch (error) {
      throw new Error(`Failed to delete word: ${getErrorMessage(error)}`, { cause: error });
    }
  }
}
