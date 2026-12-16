import { Component, computed, inject } from '@angular/core';
import { AppStore } from '@fe/stores';

@Component({
  selector: 'lib-dictionary',
  templateUrl: './dictionary.html',
  styleUrl: './dictionary.scss',
})
export class Dictionary {
  protected readonly store = inject(AppStore);

  protected readonly words = computed(() => {
    const dictionaries = this.store.dictionariesValue()?.dictionaries ?? {};
    const translationsByWord = new Map<string, { language: string; text: string }[]>();

    for (const [language, entries] of Object.entries(dictionaries)) {
      for (const [word, text] of Object.entries(entries)) {
        const translations = translationsByWord.get(word) ?? [];
        translations.push({ language, text });
        translationsByWord.set(word, translations);
      }
    }

    return Array.from(translationsByWord, ([word, translations]) => ({ word, translations }));
  });
}
