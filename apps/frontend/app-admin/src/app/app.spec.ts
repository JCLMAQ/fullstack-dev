import { appConfig } from './app.config';
import { App } from '@fe/bootstrap';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  Router,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { IamAuth } from '@fe/auth';
import { AppStore } from '@fe/stores';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { firstValueFrom, isObservable } from 'rxjs';
import { PlatformAccess, platformGuard } from './access';

describe('Administration', () => {
  let token: string | undefined;
  let http: HttpTestingController;
  beforeEach(() => {
    token = 'session';
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: IamAuth, useValue: { getAccessToken: () => token } },
        { provide: AppStore, useValue: { user: signal({}) } },
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function check(section: string) {
    const route = {
      paramMap: convertToParamMap({ section }),
    } as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      platformGuard(route, {} as RouterStateSnapshot),
    );
    return isObservable(result)
      ? firstValueFrom(result)
      : Promise.resolve(result);
  }
  it('redirects anonymous visitors before loading business data', async () => {
    token = undefined;
    expect(String(await check('plans'))).toBe('/auth/login');
  });
  it('rejects unknown sections', async () => {
    expect(String(await check('unknown'))).toBe('/denied');
  });
  it('limits navigation to the granted platform permissions', async () => {
    const result = check('invoices');
    http
      .expectOne('/api/billing/catalog')
      .flush({ permissions: ['billing.catalog.read'] });
    expect(String(await result)).toBe('/denied');
    expect(
      TestBed.inject(PlatformAccess)
        .menu()
        .map((item) => item.route),
    ).toEqual(['dashboard', 'platform/billing/plans']);
  });
  it('allows a subscription manager to view contracts', async () => {
    const result = check('subscriptions');
    http
      .expectOne('/api/billing/catalog')
      .flush({ permissions: ['billing.subscription.manage'] });
    expect(await result).toBe(true);
  });
});

describe('Navigation du back-office', () => {
  it('reuses the application layout on the login screen', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/platform/billing/plans');
    fixture.detectChanges();
    expect(router.url).toBe('/auth/login');
    expect(fixture.nativeElement.querySelector('lib-header')).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('lib-custom-sidenav'),
    ).toBeTruthy();
    fixture.destroy();
  });
});
