import type { SelectDto } from '@db/prisma';
import { PrismaClientService, projectFields } from '@db/prisma-client';
import { Injectable } from '@nestjs/common';

/**
 * Service for providing optimized dictionary data
 * Aggregates translations from database into format compatible with frontend
 */
@Injectable()
export class DictionariesService {
  constructor(private readonly prisma: PrismaClientService) {}

  dictionaryWords(afterId: number, take: number, select: SelectDto<'Word'>) {
    const words = this.prisma.db.orm.public.Word
      .where({ isDeleted: 0 })
      .where((row) => row.id.gt(afterId))
      .orderBy((row) => row.id.asc())
      .limit(take);
    return projectFields('Word', words, { select }).all();
  }

  dictionaryLanguages(select: SelectDto<'Language'>) {
    const languages = this.prisma.db.orm.public.Language.orderBy((row) => row.code.asc());
    return projectFields('Language', languages, { select }).all();
  }

  /**
   * Get all dictionaries grouped by language code
   * Returns format: { en: { key: value }, fr: { key: value }, ... }
   */
  async getAllDictionaries() {
    const {
      orm: { public: orm },
    } = this.prisma.db;
    const [languages, words] = await Promise.all([
      orm.Language.select('code').all(),
      orm.Word.select('slug')
        .include('translations', (translations) =>
          translations
            .select('text')
            .include('language', (language) => language.select('code')),
        )
        .all(),
    ]);

    // Build dictionaries object grouped by language
    const dictionaries: Record<string, Record<string, string>> = {};
    const languageCodes: string[] = [];

    // Initialize dictionaries for each language
    languages.forEach((lang) => {
      dictionaries[lang.code] = {};
      languageCodes.push(lang.code);
    });

    // Populate dictionaries with translations
    words.forEach((word) => {
      word.translations.forEach((translation) => {
        if (!translation.language) return;
        const langCode = translation.language.code;
        // Use word slug as key and translation text as value
        dictionaries[langCode][word.slug] = translation.text;
      });
    });

    return {
      dictionaries,
      languages: languageCodes,
    };
  }

  /**
   * Get dictionary for a specific language
   * Returns format: { key: value, ... }
   */
  async getDictionaryByLanguage(languageCode: string) {
    // Get language
    const db = this.prisma.db;
    const language = await db.orm.public.Language.where({
      code: languageCode,
    }).first();

    if (!language) {
      throw new Error(`Language ${languageCode} not found`);
    }

    // Get all translations for this language
    const translations = await db.orm.public.Translation.where({
      languageId: language.id,
    })
      .select('text')
      .include('word', (word) => word.select('slug'))
      .all();

    // Build dictionary object
    const dictionary: Record<string, string> = {};
    translations.forEach((translation) => {
      if (translation.word)
        dictionary[translation.word.slug] = translation.text;
    });

    return dictionary;
  }

  /**
   * Get all translations for a specific word grouped by language
   * Returns format: { slug: "apple", type: "WORD", translations: { en: "apple", fr: "pomme" } }
   */
  async getWordTranslations(slug: string) {
    const db = this.prisma.db;
    const word = await db.orm.public.Word.where({ slug })
      .select('slug', 'type')
      .include('translations', (translations) =>
        translations
          .select('text')
          .include('language', (language) => language.select('code')),
      )
      .first();

    if (!word) {
      throw new Error(`Word ${slug} not found`);
    }

    // Build translations object grouped by language code
    const translations: Record<string, string> = {};
    word.translations.forEach((translation) => {
      if (translation.language)
        translations[translation.language.code] = translation.text;
    });

    return {
      slug: word.slug,
      type: word.type,
      translations,
    };
  }
}
