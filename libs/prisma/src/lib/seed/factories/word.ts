import type { SeedOrm } from '../seed-orm';
import { DictioEntryType } from '../../contract-enums';
import type { Prisma } from '../../../index';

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
