import type { SeedOrm } from '../seed-orm';
import { DictioEntryType } from '../../generated/prisma/enums';
import type { Prisma } from '../../generated/prisma/browser';

export const dataWord = (
  slug: string,
  type: DictioEntryType = DictioEntryType.WORD
): Prisma.WordCreateInput => {
  return {
    slug,
    type,
  };
};

export const createWord = async (
  slug: string,
  type: DictioEntryType,
  orm: SeedOrm
) => {
  return orm.Word.create({ slug, type });
};
