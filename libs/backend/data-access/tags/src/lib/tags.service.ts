import { Prisma, TagCategories, TagWithRelations } from '@db/prisma';
import { whereDto, PrismaClientService } from '@db/prisma-client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateTagDto, TagListItem, UpdateTagDto } from './dto/tag.dto';

const TAG_INCLUDE = {
	tagCategories: true,
	tagTranslates: {
		include: {
			language: true,
		},
		orderBy: {
			languageId: 'asc',
		},
	},
	mainTag: true,
	SubTags: {
		include: {
			tagCategories: true,
			tagTranslates: {
				include: {
					language: true,
				},
				orderBy: {
					languageId: 'asc',
				},
			},
		},
		orderBy: {
			position: 'asc',
		},
	},
	Todos: true,
	Tasks: true,
	Groups: true,
	Posts: true,
	Files: true,
} as const satisfies Prisma.TagValueInclude;

const TAG_LIST_INCLUDE = {
	tagCategories: true,
	_count: {
		select: {
			SubTags: true,
			Todos: true,
			Tasks: true,
			Groups: true,
			Posts: true,
			Files: true,
		},
	},
} as const satisfies Prisma.TagValueInclude;

@Injectable()
export class TagsService {
	constructor(private readonly prisma: PrismaClientService) {}

	async listTags(args: Prisma.TagValueFindManyArgs): Promise<TagListItem[]> {
		const tags = (await this.prisma.query('TagValue').findMany({
			...args,
			include: TAG_LIST_INCLUDE,
		})) as Prisma.TagValueGetPayload<{ include: typeof TAG_LIST_INCLUDE }>[];

		return tags.map((tag) => this.buildTagListItem(tag));
	}

	async listTagCategories(args?: Prisma.TagCategoriesFindManyArgs): Promise<TagCategories[]> {
		const where = { isDeleted: 0, ...(args?.where ?? {}) };
		return this.prisma.query('TagCategories').findMany({
			...args,
			where,
			orderBy: args?.orderBy ?? { modelName: 'asc' },
		});
	}

	async countTags(where: Prisma.TagValueWhereInput): Promise<number> {
		const { total } = await this.prisma.db.orm.public.TagValue
		  .where(whereDto('TagValue', where))
		  .aggregate((row) => ({ total: row.count() }));
		return total;
	}

	async getTagById(id: number, includeDeleted = false): Promise<TagWithRelations> {
		const tag = await this.prisma.query('TagValue').findUnique({
			where: { id },
			include: TAG_INCLUDE,
		});

		if (!tag) {
			throw new NotFoundException(`Tag ${id} introuvable`);
		}

		if (!includeDeleted && tag.isDeleted) {
			throw new NotFoundException(`Tag ${id} introuvable`);
		}

		return tag;
	}

	async createTag(payload: CreateTagDto): Promise<TagWithRelations> {
		const { translations, ...data } = payload;

		return this.prisma.query('TagValue').create({
			data: {
				...data,
				tagTranslates: translations?.length
					? {
							create: translations.map((translation) => ({ ...translation })),
						}
					: undefined,
			},
			include: TAG_INCLUDE,
		});
	}

	async updateTag(id: number, payload: UpdateTagDto): Promise<TagWithRelations> {
		await this.getTagById(id);

		const { translations, ...data } = payload;

		return this.prisma.transaction(async (query, tx) => {
			const tag = await query('TagValue').update({
				where: { id },
				data,
				include: TAG_INCLUDE,
			});

			if (translations === undefined) return tag;

			const tagTranslations = tx.orm.public.TagTranslate;
			await tagTranslations.where({ tagId: id }).deleteAndCount();
			if (translations.length) {
				await tagTranslations.createAndCount(translations.map(({ languageId, translation, description }) => ({
					tagId: id,
					languageId,
					translation,
					description,
				})));
			}
			const updated = await query('TagValue').findUnique({ where: { id }, include: TAG_INCLUDE });
			if (!updated) throw new NotFoundException(`Tag ${id} introuvable`);
			return updated;
		});
	}

	async softDeleteTag(id: number): Promise<TagWithRelations> {
		const tag = await this.getTagById(id, true);

		if (tag.isDeleted) {
			throw new BadRequestException(`Le tag ${id} est déjà supprimé`);
		}

		return this.prisma.query('TagValue').update({
			where: { id },
			data: {
				isDeleted: 1,
				isDeletedDT: new Date(),
			},
			include: TAG_INCLUDE,
		});
	}

	async restoreTag(id: number): Promise<TagWithRelations> {
		const tag = await this.getTagById(id, true);

		if (!tag.isDeleted) {
			throw new BadRequestException(`Le tag ${id} n'est pas supprimé`);
		}

		return this.prisma.query('TagValue').update({
			where: { id },
			data: {
				isDeleted: 0,
				isDeletedDT: null,
			},
			include: TAG_INCLUDE,
		});
	}

	async deleteTag(id: number): Promise<TagWithRelations> {
		await this.getTagById(id, true);
		return this.prisma.query('TagValue').delete({
			where: { id },
			include: TAG_INCLUDE,
		});
	}

	private buildTagListItem(tag: Prisma.TagValueGetPayload<{ include: typeof TAG_LIST_INCLUDE }>): TagListItem {
		const { _count, ...rest } = tag;
		const usageCount =
			(_count?.Todos ?? 0) +
			(_count?.Tasks ?? 0) +
			(_count?.Groups ?? 0) +
			(_count?.Posts ?? 0) +
			(_count?.Files ?? 0);

		return {
			...rest,
			subTagCount: _count?.SubTags ?? 0,
			usageCount,
		};
	}
}
