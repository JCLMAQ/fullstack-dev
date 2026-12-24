import { Prisma, TagCategories, TagWithRelations } from '@db/prisma';
import {
  createData,
  PrismaClientService,
  readPage,
  uniqueWhere,
  updateInTransaction,
  whereDto,
} from '@db/prisma-client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateTagDto, TagListItem, UpdateTagDto } from './dto/tag.dto';

type TagPage<T> = Omit<T, 'select' | 'include' | 'omit'>;

type Tags = PrismaClientService['db']['orm']['public']['TagValue'];

function tagDetails(tags: Tags) {
  return tags
    .include('tagCategories')
    .include('tagTranslates', (translations) =>
      translations.include('language').orderBy((row) => row.languageId.asc()))
    .include('mainTag')
    .include('SubTags', (children) => children
      .include('tagCategories')
      .include('tagTranslates', (translations) =>
        translations.include('language').orderBy((row) => row.languageId.asc()))
      .orderBy((row) => row.position.asc()))
    .include('Todos')
    .include('Tasks')
    .include('Groups')
    .include('Posts')
    .include('Files');
}

type TagRow = Awaited<ReturnType<ReturnType<typeof tagDetails>['first']>>;

function tagDto(row: TagRow, id?: number): TagWithRelations {
  if (!row) throw new NotFoundException(`Tag ${id} introuvable`);
  return {
    ...row,
    Files: row.Files.map((file) => ({ ...file, tags: file.tags && [...file.tags] })),
  };
}

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaClientService) {}

  async listTags(args: TagPage<Prisma.TagValueFindManyArgs>): Promise<TagListItem[]> {
    const tags = await readPage(this.prisma.db, 'TagValue', args, (query) => query
      .include('tagCategories')
      .include('SubTags', (rows) => rows.count())
      .include('Todos', (rows) => rows.count())
      .include('Tasks', (rows) => rows.count())
      .include('Groups', (rows) => rows.count())
      .include('Posts', (rows) => rows.count())
      .include('Files', (rows) => rows.count())
      .all());
    return tags.map(({ SubTags, Todos, Tasks, Groups, Posts, Files, ...tag }) => ({
      ...tag,
      subTagCount: SubTags,
      usageCount: Todos + Tasks + Groups + Posts + Files,
    }));
  }

  async listTagCategories(args: TagPage<Prisma.TagCategoriesFindManyArgs> = {}): Promise<TagCategories[]> {
    const where = { isDeleted: 0, ...args.where };
    return readPage(this.prisma.db, 'TagCategories', {
      ...args, where, orderBy: args.orderBy ?? { modelName: 'asc' },
    }, (query) => query.all());
  }

  async countTags(where: Prisma.TagValueWhereInput): Promise<number> {
    const { total } = await this.prisma.db.orm.public.TagValue
      .where(whereDto('TagValue', where))
      .aggregate((row) => ({ total: row.count() }));
    return total;
  }

  async getTagById(id: number, includeDeleted = false): Promise<TagWithRelations> {
    const tag = await tagDetails(this.prisma.db.orm.public.TagValue).where({ id }).first();
    if (!includeDeleted && tag?.isDeleted) throw new NotFoundException(`Tag ${id} introuvable`);
    return tagDto(tag, id);
  }

  async createTag({ translations, ...data }: CreateTagDto): Promise<TagWithRelations> {
    const values = createData('TagValue', {
      ...data,
      tagTranslates: translations?.length ? { create: translations } : undefined,
    });
    return tagDto(await tagDetails(this.prisma.db.orm.public.TagValue).create(values));
  }

  async updateTag(id: number, { translations, ...data }: UpdateTagDto): Promise<TagWithRelations> {
    return this.prisma.db.transaction(async (tx) => {
      const where = { id, isDeleted: 0 };
      const missing = `Tag ${id} introuvable`;
      if (Object.keys(data).length) {
        await updateInTransaction(tx, 'TagValue', where, data,
          (query, values) => query.updateFirst(values), missing);
      } else {
        const current = await tx.orm.public.TagValue.where(uniqueWhere('TagValue', where))
          .forNoKeyUpdate().first();
        if (!current) throw new NotFoundException(missing);
      }

      if (translations !== undefined) {
        const tagTranslations = tx.orm.public.TagTranslate;
        await tagTranslations.where({ tagId: id }).deleteAndCount();
        if (translations.length) {
          await tagTranslations.createAndCount(translations.map(({ languageId, translation, description }) => ({
            tagId: id, languageId, translation, description,
          })));
        }
      }
      return tagDto(await tagDetails(tx.orm.public.TagValue).where({ id }).first(), id);
    });
  }

  private async deletionState(id: number) {
    const tag = await this.prisma.db.orm.public.TagValue
      .where(uniqueWhere('TagValue', { id })).select('isDeleted').first();
    if (!tag) throw new NotFoundException(`Tag ${id} introuvable`);
    return tag.isDeleted;
  }

  async softDeleteTag(id: number): Promise<TagWithRelations> {
    const isDeleted = await this.deletionState(id);
    if (isDeleted) throw new BadRequestException(`Le tag ${id} est déjà supprimé`);
    const updated = await tagDetails(this.prisma.db.orm.public.TagValue)
      .where({ id, isDeleted })
      .updateFirst({ isDeleted: 1, isDeletedDT: new Date() });
    return tagDto(updated, id);
  }

  async restoreTag(id: number): Promise<TagWithRelations> {
    const isDeleted = await this.deletionState(id);
    if (!isDeleted) throw new BadRequestException(`Le tag ${id} n'est pas supprimé`);
    const updated = await tagDetails(this.prisma.db.orm.public.TagValue)
      .where({ id, isDeleted })
      .updateFirst({ isDeleted: 0, isDeletedDT: null });
    return tagDto(updated, id);
  }

  async deleteTag(id: number): Promise<TagWithRelations> {
    return tagDto(await tagDetails(this.prisma.db.orm.public.TagValue).where(uniqueWhere('TagValue', { id })).deleteFirst(), id);
  }
}
