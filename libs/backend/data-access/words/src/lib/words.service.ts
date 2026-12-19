import { Prisma, Word } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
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
      return await this.prisma.query('Word').create({
        data,
        include: {
          translations: {
            include: {
              language: true,
            },
          },
        },
      });
    } catch (error) {
      throw new Error(`Failed to create word: ${getErrorMessage(error)}`);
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
      return await this.prisma.query('Word').findMany({
        skip,
        take,
        where,
        orderBy: orderBy || { createdAt: 'desc' },
        include: {
          translations: {
            include: {
              language: true,
            },
          },
        },
      });
    } catch (error) {
      throw new Error(`Failed to fetch words: ${getErrorMessage(error)}`);
    }
  }

  async findOne(id: number): Promise<Word> {
    try {
      const db = await this.prisma.getPrisma8();
      const word =
        (await db.orm.public.Word.where({ id })
          .include('translations', (relation) => relation.include('language'))
          .first()) ?? null;

      if (!word) {
        throw new Error(`Word with ID ${id} not found`);
      }

      return word;
    } catch (error) {
      throw new Error(`Failed to fetch word: ${getErrorMessage(error)}`);
    }
  }

  async findBySlug(slug: string): Promise<Word | null> {
    try {
      const db = await this.prisma.getPrisma8();
      return (
        (await db.orm.public.Word.where({ slug })
          .include('translations', (relation) => relation.include('language'))
          .first()) ?? null
      );
    } catch (error) {
      throw new Error(`Failed to fetch word by slug: ${getErrorMessage(error)}`);
    }
  }

  async update(id: number, data: Prisma.WordUpdateInput): Promise<Word> {
    try {
      await this.findOne(id);
      return await this.prisma.query('Word').update({
        where: { id },
        data,
        include: {
          translations: {
            include: {
              language: true,
            },
          },
        },
      });
    } catch (error) {
      throw new Error(`Failed to update word: ${getErrorMessage(error)}`);
    }
  }

  async remove(id: number): Promise<Word> {
    try {
      const db = await this.prisma.getPrisma8();
      const deleted = await db.orm.public.Word.where({ id })
        .include('translations', (rows) => rows.include('language'))
        .deleteFirst();
      if (!deleted) throw new Error(`Word with ID ${id} not found`);
      return deleted;
    } catch (error) {
      throw new Error(`Failed to delete word: ${getErrorMessage(error)}`);
    }
  }
}
