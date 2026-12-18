import type { Prisma } from '../../generated/prisma/browser';

export function languageFactory(code: string, name: string): Prisma.LanguageCreateInput {
  return {
    code,
    name,
  };
}
