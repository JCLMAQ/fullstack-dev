import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { wordSchema } from './word.schema';
import {
  DictioEntryType,
  type CreateWordDto,
  type Translation,
  type UpdateWordDto,
  type Word,
  TranslationApiService,
  WordApiService,
} from '@fe/dictionary-data-access';

@Injectable()
export class DictionaryEditor {
  private readonly wordApiService = inject(WordApiService);
  private readonly translationApiService = inject(TranslationApiService);
  readonly dictionary = this.wordApiService.tableResource();
  private readonly data = computed(() => (this.dictionary.hasValue() ? this.dictionary.value() : null));
  readonly words = linkedSignal<Word[]>(() => this.data()?.words ?? []);
  readonly translations = linkedSignal<Translation[]>(() => this.data()?.translations ?? []);
  readonly languages = computed(() => this.data()?.languages ?? []);
  readonly editingRowId = signal<number | null>(null);
  readonly addingNewRow = signal<boolean>(false);
  readonly translationEditState = signal<Record<number, string>>({});
  readonly newTranslationState = signal<Record<number, string>>({});
  readonly editState = signal<CreateWordDto>({ slug: '', type: DictioEntryType.WORD });
  readonly editForm = form(this.editState, wordSchema);
  readonly addState = signal<CreateWordDto>({ slug: '', type: DictioEntryType.WORD });
  readonly addForm = form(this.addState, wordSchema);
  readonly hasAtLeastOneTranslation = computed(() => {
    const translations = this.newTranslationState();
    return Object.values(translations).some((t) => t && t.trim().length > 0);
  });

  onEdit(word: Word): void {
    this.editingRowId.set(word.id);
    this.editState.set({
      slug: word.slug,
      type: word.type,
    });

    const translations = this.translations().filter((t) => t.wordId === word.id);
    const transState: Record<number, string> = {};
    this.languages().forEach((lang) => {
      const t = translations.find((tr) => tr.languageId === lang.id);
      transState[lang.id] = t?.text || '';
    });
    this.translationEditState.set(transState);
  }

  onCancelEdit(): void {
    this.editingRowId.set(null);
    this.editState.set({ slug: '', type: DictioEntryType.WORD });
    this.translationEditState.set({});
  }

  onSaveEdit(word: Word): void {
    if (!this.editForm().valid()) return;

    const formValue = this.editState();
    const dto: UpdateWordDto = {
      slug: formValue.slug,
      type: formValue.type,
    };

    this.wordApiService.update(word.id, dto).subscribe(
      (updatedWord) => {
        const wordIndex = this.words().findIndex((w) => w.id === word.id);
        if (wordIndex !== -1) {
          const updated = [...this.words()];
          updated[wordIndex] = updatedWord;
          this.words.set(updated);
        }
        this.editingRowId.set(null);
        this.editState.set({ slug: '', type: DictioEntryType.WORD });
        this.translationEditState.set({});
      },
      (error) => {
        console.error('Error updating word:', error);
      },
    );

    // Save Translations
    const transState = this.translationEditState();
    const currentTranslations = this.translations().filter((t) => t.wordId === word.id);

    this.languages().forEach((lang) => {
      const newText = transState[lang.id];
      const existingTrans = currentTranslations.find((t) => t.languageId === lang.id);

      if (existingTrans) {
        if (newText !== existingTrans.text) {
          this.translationApiService
            .update(existingTrans.id, {
              text: newText,
              languageId: lang.id,
              wordId: word.id,
            })
            .subscribe((updated) => {
              this.translations.update((ts) => ts.map((t) => (t.id === updated.id ? updated : t)));
            });
        }
      } else if (newText) {
        this.translationApiService
          .create({ text: newText, languageId: lang.id, wordId: word.id })
          .subscribe((created) => this.translations.update((ts) => [...ts, created]));
      }
    });
  }

  onAdd(): void {
    this.addingNewRow.set(true);
    this.addState.set({ slug: '', type: DictioEntryType.WORD });
    this.newTranslationState.set({});
  }

  onCancelAdd(): void {
    this.addingNewRow.set(false);
    this.addState.set({ slug: '', type: DictioEntryType.WORD });
    this.newTranslationState.set({});
  }

  onSaveAdd(): void {
    if (!this.addForm().valid() || !this.hasAtLeastOneTranslation()) return;

    const formValue = this.addState();
    const dto: CreateWordDto = {
      slug: formValue.slug,
      type: formValue.type,
    };

    this.wordApiService.create(dto).subscribe(
      (newWord) => {
        this.words.set([...this.words(), newWord]);

        // Save translations for the new word
        const transState = this.newTranslationState();
        this.languages().forEach((lang) => {
          const text = transState[lang.id];
          if (text) {
            this.translationApiService
              .create({ text, languageId: lang.id, wordId: newWord.id })
              .subscribe((created) => this.translations.update((ts) => [...ts, created]));
          }
        });

        this.addingNewRow.set(false);
        this.addState.set({ slug: '', type: DictioEntryType.WORD });
        this.newTranslationState.set({});
      },
      (error) => {
        console.error('Error creating word:', error);
      },
    );
  }

  isEditing(word: Word): boolean {
    return this.editingRowId() === word.id;
  }

  isAddingNew(): boolean {
    return this.addingNewRow();
  }

  updateTranslation(languageId: number, text: string): void {
    this.translationEditState.update((state) => ({
      ...state,
      [languageId]: text,
    }));
  }

  updateNewTranslation(languageId: number, text: string): void {
    this.newTranslationState.update((state) => ({
      ...state,
      [languageId]: text,
    }));
  }

  delete(id: number) {
    this.wordApiService.delete(id).subscribe(() => {
      this.words.update((words) => words.filter((word) => word.id !== id));
      this.translations.update((rows) => rows.filter((row) => row.wordId !== id));
    });
  }
}
