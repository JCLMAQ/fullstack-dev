import { InMemoryCache } from '@apollo/client/core';
import { provideApollo } from 'apollo-angular';
import { HttpLink } from 'apollo-angular/http';
import {
  ApplicationConfig,
  inject,
  type Signal,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideNativeDateAdapter } from '@angular/material/core';
import {
  provideRouter,
  withComponentInputBinding,
  withExperimentalAutoCleanupInjectors,
} from '@angular/router';
import { provideTranslateService, TranslateLoader } from '@ngx-translate/core';

import {
  HttpClient,
  provideHttpClient,
  withFetch,
  withInterceptors,
} from '@angular/common/http';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { LocalStorageCleanerService } from '@fe/shared';
import {
  DICTIONARIES_TOKEN,
  ENVIRONMENT_TOKEN,
  IAM_AUTH_TOKEN,
  LOCALSTORAGE_CLEANER_TOKEN,
  MENU_ITEMS_TOKEN,
} from '@fe/tokens';

import type { Routes } from '@angular/router';
import { DICTIONARIES } from './data/dictionaries';
import { ADMIN_LAYOUT, type MenuItems } from '@fe/tokens';
// import { provideAnimations } from '@angular/platform-browser/animations';
import {
  provideSignalFormsConfig,
  SignalFormsConfig,
} from '@angular/forms/signals';
import { IamAuth, iamAuthInterceptorFn } from '@fe/auth';
import {
  dictionariesErrorInterceptor,
  LanguageInterceptor,
  LoggingInterceptor,
  provideAppErrorHandler,
} from '@fe/shared';
import { ENVIRONMENT_DATA } from './environments/environment';
import { MultiTranslateHttpLoader } from './data/MultiTranslateHttpLoader';

const NG_STATUS_CLASSES: SignalFormsConfig['classes'] = {
  // 1. Success State: Green ring when valid and dirty
  'ring-green-500': ({ state }) => state().valid() && state().dirty(),
  'border-green-500': ({ state }) => state().valid() && state().dirty(),
  'bg-green-50': ({ state }) => state().valid() && state().dirty(),
  'dark:bg-green-950': ({ state }) => state().valid() && state().dirty(),

  // 2. Error State: Red ring when invalid and touched
  'ring-red-500': ({ state }) => state().invalid() && state().touched(),
  'border-red-500': ({ state }) => state().invalid() && state().touched(),
  'bg-red-50': ({ state }) => state().invalid() && state().touched(),
  'dark:bg-red-950': ({ state }) => state().invalid() && state().touched(),

  // 3. Pending State: Blue pulse during async validation
  'animate-pulse': ({ state }) => state().pending(),
  'bg-blue-50': ({ state }) => state().pending(),
  'dark:bg-blue-950': ({ state }) => state().pending(),
};

// From https://dev.to/gramli/angular-custom-multi-file-translation-loader-for-ngx-translate-2lcd?context=digest

export function HttpLoaderFactory(http: HttpClient): TranslateLoader {
  return new MultiTranslateHttpLoader(http, [
    { prefix: '/i18n/', suffix: '.json' },
    { prefix: '/i18n/domains/', suffix: '.json' },
    { prefix: '/i18n/features/', suffix: '.json' },
    { prefix: '/i18n/utils/', suffix: '.json' },
  ]);
}

export function createAppConfig(
  appRoutes: Routes,
  menu: () => MenuItems[] | Signal<MenuItems[]>,
  admin = false,
): ApplicationConfig {
  const environment = admin
    ? {
        ...ENVIRONMENT_DATA,
        API_FRONTEND_URL: location.origin,
        API_FRONTEND: location.hostname,
        API_FRONTEND_PORT: location.port,
      }
    : ENVIRONMENT_DATA;
  return {
    providers: [
      provideApollo(() => {
        const prefix = (
          inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
        ).replace(/^\/|\/$/g, '');
        return {
          link: inject(HttpLink).create({
            uri: '/' + (prefix ? prefix + '/' : '') + 'graphql',
          }),
          cache: new InMemoryCache(),
        };
      }),
      provideZonelessChangeDetection(),
      provideBrowserGlobalErrorListeners(),
      provideRouter(
        appRoutes,
        withComponentInputBinding(),
        withExperimentalAutoCleanupInjectors(),
      ),
      // provideAnimations(),

      provideHttpClient(
        withFetch(),
        withInterceptors([
          iamAuthInterceptorFn,
          dictionariesErrorInterceptor,
          LanguageInterceptor,
          LoggingInterceptor,
        ]),
      ),

      provideTranslateService({
        lang: 'fr',
        fallbackLang: 'en',
        loader: {
          provide: TranslateLoader,
          useFactory: HttpLoaderFactory,
          deps: [HttpClient],
        },
      }),

      provideNativeDateAdapter(),
      // Provide the translaton dictionary for the dictionary store
      // { provide: DICTIONARIES_TOKEN, useValue: dictionaries },
      { provide: DICTIONARIES_TOKEN, useValue: DICTIONARIES },
      // Provide the menu items for the left menu
      { provide: ADMIN_LAYOUT, useValue: admin },
      { provide: MENU_ITEMS_TOKEN, useFactory: menu },
      // Provide the environment configuration for the API URL and other settings
      { provide: ENVIRONMENT_TOKEN, useValue: environment },
      { provide: IAM_AUTH_TOKEN, useExisting: IamAuth },
      {
        provide: LOCALSTORAGE_CLEANER_TOKEN,
        useClass: LocalStorageCleanerService,
      },
      {
        provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
        useValue: {
          appearance: 'outline',
          floatLabel: 'never',
          subscriptSizing: 'dynamic',
        },
      },
      // For the Phone-number-input
      // { provide: LOCALE_ID, useValue: 'be-BE' },
      // {
      //   provide: COUNTRY_NAME_OVERRIDES,
      //   useValue: countryOverrides
      // },

      provideAppErrorHandler(),

      // https://medium.com/@amosisaila/angular-21-0-1-the-missing-style-link-in-signal-forms-bb8571e90f61
      provideSignalFormsConfig({
        classes: NG_STATUS_CLASSES,
      }),

      // Idle Timeout instancié via AppComponent pour éviter les dépendances croisées
    ],
  };
}
