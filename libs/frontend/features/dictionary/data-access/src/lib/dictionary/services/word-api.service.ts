import { rxResource } from '@angular/core/rxjs-interop';
import { Apollo } from 'apollo-angular';
import { EMPTY, expand, map, reduce, type Observable } from 'rxjs';
import {
  DictionaryPageDocument,
  type DictionaryPageQuery,
} from './dictionary.generated';
import {
  HttpClient,
  httpResource,
  HttpResourceRef,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import {
  DictioEntryType,
  type Language,
  type Translation,
  type CreateWordDto,
  type UpdateWordDto,
  type Word,
} from '../models';

/**
 * Service for interacting with Word API endpoints
 */
@Injectable({
  providedIn: 'root',
})
export class WordApiService {
  readonly #http = inject(HttpClient);
  readonly #environment = inject(ENVIRONMENT_TOKEN);

  /**
   * Build API endpoint with proper prefix
   */
  #buildEndpoint(path: string): string {
    const prefix = this.#environment.API_BACKEND_PREFIX ?? '';
    const normalizedPrefix = prefix.replace(/^\//, '').replace(/\/$/, '');
    return `${normalizedPrefix}/words${path}`;
  }

  // Keep the full dataset for local search and sorting. Languages are fetched once.
  tableResource() {
    const apollo = inject(Apollo);
    const take = 500;
    const page = (afterId: number) =>
      apollo
        .query({
          query: DictionaryPageDocument,
          variables: { afterId, take, withLanguages: afterId === 0 },
          fetchPolicy: 'no-cache',
        })
        .pipe(
          map(({ data }) => {
            if (!data) throw new Error('Missing dictionary data');
            return data;
          }),
        );

    type Table = {
      words: Word[];
      translations: Translation[];
      languages: Language[];
    };
    return rxResource({
      stream: () =>
        page(0).pipe(
          expand(({ dictionaryWords }: DictionaryPageQuery) =>
            dictionaryWords.length === take
              ? page(dictionaryWords[take - 1].id)
              : EMPTY,
          ),
          reduce(
            (table: Table, { dictionaryWords, dictionaryLanguages }) => {
              if (dictionaryLanguages) table.languages = dictionaryLanguages;
              for (const { translations, ...word } of dictionaryWords) {
                table.words.push({ ...word, type: DictioEntryType[word.type] });
                for (const translation of translations) {
                  table.translations.push({ ...translation, wordId: word.id });
                }
              }
              return table;
            },
            { words: [], translations: [], languages: [] } as Table,
          ),
          map((table) => {
            table.words.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            return table;
          }),
        ),
    });
  }

  getAllResource(params?: {
    skip?: number;
    take?: number;
    slug?: string;
    type?: DictioEntryType;
  }) {
    return this.getAll(params);
  }
  /**
   * Get all words with optional filters
   */
  getAll(params?: {
    skip?: number;
    take?: number;
    slug?: string;
    type?: DictioEntryType;
  }): HttpResourceRef<Word[] | undefined> {
    const endpoint = this.#buildEndpoint('');
    return httpResource<Word[]>(() => ({
      url: endpoint,
      method: 'GET',
      params,
    }));
  }

  /**
   * Get word by ID
   */
  getById(id: number): HttpResourceRef<Word | undefined> {
    const endpoint = this.#buildEndpoint(`/${id}`);
    return httpResource<Word>(() => ({
      url: endpoint,
      method: 'GET',
    }));
  }

  /**
   * Get word by slug
   */
  getBySlug(slug: string): HttpResourceRef<Word | undefined> {
    const endpoint = this.#buildEndpoint(`/slug/${slug}`);
    return httpResource<Word>(() => ({
      url: endpoint,
      method: 'GET',
    }));
  }

  /**
   * Create a new word
   */
  create(dto: CreateWordDto): Observable<Word> {
    const endpoint = this.#buildEndpoint('');
    return this.#http.post<Word>(endpoint, dto);
  }

  /**
   * Update a word
   */
  update(id: number, dto: UpdateWordDto): Observable<Word> {
    const endpoint = this.#buildEndpoint(`/${id}`);
    return this.#http.patch<Word>(endpoint, dto);
  }

  /**
   * Delete a word
   */
  delete(id: number): Observable<Word> {
    const endpoint = this.#buildEndpoint(`/${id}`);
    return this.#http.delete<Word>(endpoint);
  }
}
