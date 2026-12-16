import type { Dictionaries } from '@fe/models';

/**
 * Response from /dictionaries/all endpoint
 * Groups all translations by language code
 */
export interface DictionariesResponse {
  dictionaries: Dictionaries;
  languages: string[];
}

/**
 * Word with all its translations grouped by language
 */
export interface WordWithTranslations {
  slug: string;
  type: string;
  translations: Record<string, string>; // { en: "apple", fr: "pomme", ... }
}
