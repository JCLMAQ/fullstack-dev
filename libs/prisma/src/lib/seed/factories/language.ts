import type { Prisma } from '../../../index';

export function languageFactory(code: string, name: string): Prisma.LanguageCreateInput {
  return {
    code,
    name,
  };
}
