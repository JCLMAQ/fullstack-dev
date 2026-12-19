import { inject } from '@angular/core';
import { InMemoryCache } from '@apollo/client/core';
import { provideApollo } from 'apollo-angular';
import { HttpLink } from 'apollo-angular/http';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ENVIRONMENT_TOKEN,
  IAM_AUTH_TOKEN,
  LOCALSTORAGE_CLEANER_TOKEN,
} from '@fe/tokens';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DictionaryTable } from './dictionary-table';

describe('DictionaryTable', () => {
  let component: DictionaryTable;
  let fixture: ComponentFixture<DictionaryTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideApollo(() => ({
          cache: new InMemoryCache(),
          link: inject(HttpLink).create({ uri: '/api/graphql' }),
        })),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
        provideTranslateService(),
        { provide: IAM_AUTH_TOKEN, useValue: {} },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
      ],
      imports: [DictionaryTable],
    }).compileComponents();

    fixture = TestBed.createComponent(DictionaryTable);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('joins translations across pages and keeps languages without translations', async () => {
    const http = TestBed.inject(HttpTestingController);
    const tick = async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();
    };
    await tick();
    const first = http.expectOne('/api/graphql');
    expect(first.request.body.variables).toEqual({
      afterId: 0,
      take: 500,
      withLanguages: true,
    });
    const word = (id: number) => ({
      id,
      slug: 'slug-' + id,
      type: 'WORD',
      createdAt: '2026-01-01T00:00:00.000Z',
      translations: [],
    });
    first.flush({
      data: {
        dictionaryLanguages: [
          { id: 1, code: 'en', name: 'English' },
          { id: 2, code: 'fr', name: 'French' },
        ],
        dictionaryWords: Array.from({ length: 500 }, (_, i) => word(i + 2)),
      },
    });
    await tick();
    const next = http.expectOne('/api/graphql');
    expect(next.request.body.variables).toEqual({
      afterId: 501,
      take: 500,
      withLanguages: false,
    });
    next.flush({
      data: {
        dictionaryWords: [
          {
            ...word(505),
            type: 'TAG',
            translations: [{ id: 12, languageId: 2, text: 'Bonjour' }],
          },
        ],
      },
    });
    await tick();
    expect(component.words()).toHaveLength(501);
    expect(component.languages()).toHaveLength(2);
    component.searchFilter.set('bonjour');
    expect(component.filteredWords().map((item) => item.word.id)).toEqual([
      505,
    ]);
    expect(
      component.filteredWords()[0].translationsByLanguage.get(2)?.wordId,
    ).toBe(505);
    http.verify();
  });
});
