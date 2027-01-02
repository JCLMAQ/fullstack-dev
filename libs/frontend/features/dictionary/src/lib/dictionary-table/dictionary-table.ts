import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, linkedSignal, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

import { form, FormField } from '@angular/forms/signals';
import { MatSortModule, Sort } from '@angular/material/sort';
import { DictionaryPaginatorIntl } from '@fe/material';
import { ConfirmDialogService } from '@fe/messages';
import { TranslateService } from '@ngx-translate/core';
import type { Word, Translation } from '@fe/dictionary-data-access';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { of, switchMap, timer, map } from 'rxjs';
import { searchSchema } from './word.schema';
import { DictionaryEditor } from './dictionary-editor';

export interface WordWithTranslations {
  word: Word;
  translationsByLanguage: Map<number, Translation>;
}

@Component({
  selector: 'lib-dictionary-table',
  standalone: true,
  templateUrl: './dictionary-table.html',
  styleUrl: './dictionary-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatTableModule,
    MatSortModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatTooltipModule,
    MatPaginatorModule,
    FormField,
    MatDialogModule,
  ],
  providers: [DictionaryEditor, { provide: MatPaginatorIntl, useClass: DictionaryPaginatorIntl }],
})
export class DictionaryTable {
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly translate = inject(TranslateService);

  readonly editor = inject(DictionaryEditor);
  readonly words = this.editor.words;
  readonly translations = this.editor.translations;
  readonly languages = this.editor.languages;
  readonly pageSize = signal(10);
  readonly searchState = signal<{ search: string }>({ search: '' });
  readonly searchForm = form(this.searchState, searchSchema);

  element!: WordWithTranslations;
  protected readonly dictionary = this.editor.dictionary;
  private readonly search = toSignal(
    toObservable(this.searchState).pipe(
      switchMap(({ search }) => (search ? timer(300).pipe(map(() => search)) : of(''))),
    ),
    { initialValue: '' },
  );
  readonly searchFilter = linkedSignal(this.search);
  readonly pageIndex = linkedSignal({ source: this.searchFilter, computation: () => 0 });

  readonly displayedColumns = computed(() => {
    const langColumns = this.languages().map((l) => l.code.toLowerCase());
    return ['id', 'slug', 'type', ...langColumns, 'actions'];
  });

  readonly wordsWithTranslations = computed(() => {
    const index = new Map<number, Map<number, Translation>>();
    for (const translation of this.translations()) {
      const row = index.get(translation.wordId) ?? new Map<number, Translation>();
      row.set(translation.languageId, translation);
      index.set(translation.wordId, row);
    }
    return this.words().map((word) => ({
      word,
      translationsByLanguage: index.get(word.id) ?? new Map<number, Translation>(),
    }));
  });

  readonly filteredWords = computed(() => {
    const filter = this.searchFilter().toLowerCase().trim();
    return this.wordsWithTranslations().filter((item) => {
      if (!filter) return true;
      const matchSlug = item.word.slug?.toLowerCase().includes(filter);
      const matchType = item.word.type?.toLowerCase().includes(filter);
      const matchTranslations = Array.from(item.translationsByLanguage.values()).some((t) =>
        t.text?.toLowerCase().includes(filter),
      );
      return matchSlug || matchType || matchTranslations;
    });
  });

  onClearSearch(): void {
    this.searchState.set({ search: '' });
  }

  onDelete(id: number, slug: string): void {
    this.confirmDialog
      .confirm({
        title: this.translate.instant('common.confirmationTitle'),
        message: this.translate.instant('common.confirmDeleteWord', { slug }),
        confirmText: this.translate.instant('common.delete'),
        cancelText: this.translate.instant('common.cancel'),
        confirmColor: 'warn',
      })
      .subscribe((result) => {
        if (result) this.editor.delete(id);
      });
  }

  onVirtualDelete(id: number, slug: string): void {
    this.confirmDialog
      .confirm({
        title: this.translate.instant('common.confirmationTitle'),
        message: this.translate.instant('common.confirmMarkDeleteWord', { slug }),
        confirmText: this.translate.instant('common.mark'),
        cancelText: this.translate.instant('common.cancel'),
        confirmColor: 'warn',
      })
      .subscribe((result) => {
        if (result) {
          console.warn('Virtual delete not yet implemented');
        }
      });
  }

  getTranslationText(item: WordWithTranslations | undefined, languageId: number): string {
    return item?.translationsByLanguage?.get(languageId)?.text ?? '—';
  }

  onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  protected readonly sortState = signal<Sort>({ active: 'id', direction: 'asc' });

  protected onSortChange(sort: Sort) {
    this.sortState.set(sort);
  }

  protected readonly sortedWords = computed(() => {
    const words = this.filteredWords();
    const { active, direction } = this.sortState();

    if (!active || !direction) {
      return words;
    }

    const lang = this.languages().find((l) => l.code.toLowerCase() === active);
    const value = (row: WordWithTranslations) => {
      if (active === 'id' || active === 'slug' || active === 'type') return row.word[active] ?? '';
      return lang ? this.getTranslationText(row, lang.id) : '';
    };
    return [...words].sort((a, b) => {
      const left = value(a),
        right = value(b);
      return (left === right ? 0 : left < right ? -1 : 1) * (direction === 'asc' ? 1 : -1);
    });
  });

  protected readonly paginatedWords = computed(() => {
    const words = this.sortedWords(); // Changed from filteredWords()
    const startIndex = this.pageIndex() * this.pageSize();
    return words.slice(startIndex, startIndex + this.pageSize());
  });
}
