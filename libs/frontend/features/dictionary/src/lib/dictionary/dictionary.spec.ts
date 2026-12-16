import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ENVIRONMENT_TOKEN, IAM_AUTH_TOKEN, LOCALSTORAGE_CLEANER_TOKEN } from '@fe/tokens';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AppStore } from '@fe/stores';
import { Dictionary } from './dictionary';

describe('Dictionary', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
        provideRouter([]),
        provideTranslateService(),
        { provide: IAM_AUTH_TOKEN, useValue: {} },
        { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
      ],
      imports: [Dictionary],
    });
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(Dictionary);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders the translations grouped by their dictionary key', () => {
    TestBed.overrideProvider(AppStore, {
      useValue: {
        dictionariesIsLoading: signal(false),
        dictionariesError: signal(undefined),
        dictionariesValue: signal({
          dictionaries: {
            en: { greeting: 'Hello' },
            fr: { greeting: 'Bonjour' },
          },
          languages: ['en', 'fr'],
        }),
      },
    });

    const fixture = TestBed.createComponent(Dictionary);
    fixture.detectChanges();

    const content: HTMLElement = fixture.nativeElement;
    expect(content.querySelector('strong')?.textContent).toBe('greeting');
    expect(content.textContent).toContain('Hello (en)');
    expect(content.textContent).toContain('Bonjour (fr)');
  });
});
