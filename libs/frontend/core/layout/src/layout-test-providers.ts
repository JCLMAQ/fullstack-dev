import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { IamAuth } from '@fe/auth';
import { ENVIRONMENT_TOKEN, IAM_AUTH_TOKEN, LOCALSTORAGE_CLEANER_TOKEN, MENU_ITEMS_TOKEN } from '@fe/tokens';

export const layoutTestProviders = [
  provideHttpClient(),
  provideHttpClientTesting(),
  provideRouter([]),
  provideTranslateService(),
  { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_URL: '/api', defaultLanguage: 'fr' } },
  { provide: IAM_AUTH_TOKEN, useExisting: IamAuth },
  { provide: LOCALSTORAGE_CLEANER_TOKEN, useValue: {} },
  { provide: MENU_ITEMS_TOKEN, useValue: [] },
];
