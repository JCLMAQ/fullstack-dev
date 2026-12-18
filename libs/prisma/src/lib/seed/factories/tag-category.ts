import type { SeedOrm } from '../seed-orm';
import type { TagCategories } from '../../generated/prisma/browser';

type TagCategoryOptions = {
  models?: string[];
};

export async function createTagCategories(
  orm: SeedOrm,
  options?: TagCategoryOptions,
): Promise<Pick<TagCategories, 'id' | 'modelName'>[]> {
  const models = options?.models ?? ['Post', 'Task', 'Todo', 'Group', 'File'];
  const categories: Pick<TagCategories, 'id' | 'modelName'>[] = [];

  for (const modelName of models) {
    const category = await orm.TagCategories.create({
      modelName,
      recordId: `seed-${modelName.toLowerCase()}`,
      description: `Tags for ${modelName}`,
    });

    categories.push(category);
  }

  return categories;
}
