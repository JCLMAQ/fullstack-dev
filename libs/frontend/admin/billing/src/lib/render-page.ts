import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';

export async function renderPage<T>(
  component: Type<T>,
  endpoint: string,
  data: object,
  permissions: string[] = [],
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
    ],
  });
  const fixture = TestBed.createComponent(component);
  const http = TestBed.inject(HttpTestingController);
  if (endpoint !== 'subscriptions')
    http
      .expectOne('/api/billing/catalog')
      .flush({ permissions, prices: [{ id: 'p' }] });
  const url = '/api/platform/billing/' + endpoint;
  http.expectOne(url).flush(data);
  await fixture.whenStable();
  fixture.detectChanges();
  http.verify();
  return { fixture, root: fixture.nativeElement as HTMLElement, http, url };
}
