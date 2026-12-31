import type { Dictionary } from '@fe/models';

export interface DictionarySlice {
  readonly selectedLanguage: string;
  readonly selectedDictionary: Dictionary | null;
}

export const initialDictionarySlice: DictionarySlice = {
  selectedLanguage: '',
  selectedDictionary: null,
};
