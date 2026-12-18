import type { SeedOrm } from '../seed-orm';
import type { TagCategories } from '../../generated/prisma/browser';

type TagSeedOptions = {
  perCategory?: number;
  colors?: string[];
};

export async function createTagsForCategories(
  orm: SeedOrm,
  categories: Pick<TagCategories, 'id' | 'modelName'>[],
  options?: TagSeedOptions,
): Promise<void> {
  const perCategory = options?.perCategory ?? 10;
  const colors = options?.colors ?? [];
  let colorIndex = 0;

  for (const category of categories) {
    for (let i = 0; i < perCategory; i++) {
      const name = `Tag ${category.modelName} ${i + 1}`;
      const color = colors.length ? colors[colorIndex++ % colors.length] : null;

      await orm.TagValue.create({
        name,
        tagCategoriesId: category.id,
        position: i,
        color,
        published: true,
        isPublic: true,
      });
    }
  }
}
