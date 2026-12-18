import type { SeedOrm } from '../seed-orm';
import type { Prisma } from '../../generated/prisma/browser';

export const dataTranslation = (
  wordId: number,
  languageId: number,
  text: string,
  definition?: string
): Prisma.TranslationCreateInput => {
  return {
    text,
    definition,
    word: {
      connect: { id: wordId },
    },
    language: {
      connect: { id: languageId },
    },
  };
};

export const createTranslation = async (
  wordId: number,
  languageId: number,
  text: string,
  definition: string | undefined,
  orm: SeedOrm
) => {
  return orm.Translation.create({ text, definition, wordId, languageId });
};
