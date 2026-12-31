import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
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
  NavigationEnd,
  Router,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';
import { IamAuth } from '@fe/auth';
import { TranslateService } from '@ngx-translate/core';
import { AppStore } from '@fe/stores';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { filter, firstValueFrom, isObservable } from 'rxjs';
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
  function check(path: string) {
    const route = {
      routeConfig: { path },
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
    expect(String(await check('platform/billing/plans'))).toBe('/auth/login');
  });
  it('rejects unknown sections', async () => {
    expect(String(await check('platform/billing/unknown'))).toBe('/denied');
  });
  it('limits navigation to the granted platform permissions', async () => {
    const result = check('platform/billing/invoices');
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
  it('keeps company and CRM data separate from subscription management', async () => {
    const result = check('customers');
    http
      .expectOne('/api/billing/catalog')
      .flush({ permissions: ['billing.subscription.manage'] });
    expect(String(await result)).toBe('/denied');
  });
  it('opens both directories with CRM permission alone', async () => {
    const result = check('companies');
    http
      .expectOne('/api/billing/catalog')
      .flush({ permissions: ['crm.manage'] });
    expect(await result).toBe(true);
    expect(
      TestBed.inject(PlatformAccess)
        .menu()
        .map((item) => item.route),
    ).toEqual(['dashboard', 'companies', 'customers']);
  });
  it('shares read access to invoices and payments but protects tax settings', async () => {
    for (const [path, allowed] of [
      ['platform/billing/invoices', true],
      ['platform/billing/payments', true],
      ['settings', false],
    ] as const) {
      const result = check(path);
      http
        .expectOne('/api/billing/catalog')
        .flush({ permissions: ['billing.invoice.read'] });
      expect(String(await result)).toBe(allowed ? 'true' : '/denied');
    }
    const settings = check('settings');
    http
      .expectOne('/api/billing/catalog')
      .flush({ permissions: ['billing.invoice.read', 'billing.tax.manage'] });
    expect(await settings).toBe(true);
  });
  it('allows a subscription manager to view contracts', async () => {
    const result = check('platform/billing/subscriptions');
    http
      .expectOne('/api/billing/catalog')
      .flush({ permissions: ['billing.subscription.manage'] });
    expect(await result).toBe(true);
  });
});

describe('Navigation du back-office', () => {
  it('returns to the public welcome page when login is cancelled', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const root: HTMLElement = fixture.nativeElement;
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', {
      PORTAL_WELCOME: { login: 'Se connecter' },
    });
    translate.setTranslation('nl', { PORTAL_WELCOME: { login: 'Aanmelden' } });
    TestBed.inject(AppStore).switchLanguage('fr');
    await router.navigateByUrl('/');
    fixture.detectChanges();
    expect(router.url).toBe('/');
    expect(root.querySelector('lib-login')).toBeNull();
    const login = root.querySelector<HTMLAnchorElement>('lib-welcome a');
    expect(login?.textContent).toContain('Se connecter');
    const language = root.querySelector(
      'lib-welcome select',
    ) as HTMLSelectElement;
    expect(language.options.length).toBe(4);
    language.value = 'nl';
    language.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(login?.textContent).toContain('Aanmelden');
    const navigation = () =>
      firstValueFrom(
        router.events.pipe(filter((event) => event instanceof NavigationEnd)),
      );
    const opened = navigation();
    login?.click();
    await opened;
    fixture.detectChanges();
    expect(router.url).toBe('/auth/login');
    const cancel = root.querySelector<HTMLButtonElement>(
      'lib-login form + div button',
    );
    expect(cancel).toBeTruthy();
    const cancelled = navigation();
    cancel?.click();
    await cancelled;
    fixture.detectChanges();
    expect(router.url).toBe('/');
    expect(root.querySelector('lib-welcome a')?.textContent).toContain(
      'Aanmelden',
    );
    TestBed.inject(HttpTestingController).expectNone('/api/billing/catalog');
    fixture.destroy();
  });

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

describe('Fiche client', () => {
  it('shows companies without subscriptions and records follow-up against the selected company', async () => {
    const { Directory } = await import('@fe/admin-overview');
    TestBed.configureTestingModule({
      imports: [Directory],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ENVIRONMENT_TOKEN, useValue: { API_BACKEND_PREFIX: 'api' } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Directory);
    fixture.componentRef.setInput('mode', 'customers');
    fixture.detectChanges();
    const url = '/api/platform/companies';
    const company = {
      id: 'a',
      legalName: 'Entreprise A',
      code: 'A',
      status: 'ACTIVE',
    };
    http.expectOne(url).flush([company]);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Entreprise A');
    expect(root.textContent).toContain('Prospect');
    const filter =
      await TestbedHarnessEnvironment.loader(fixture).getHarness(
        MatSelectHarness,
      );
    await filter.clickOptions({ text: 'Client' });
    expect(root.textContent).not.toContain('Entreprise A');
    await filter.clickOptions({ text: 'Tous' });
    expect(root.textContent).toContain('Entreprise A');
    fixture.componentRef.setInput('id', 'a');
    fixture.detectChanges();
    const details = {
      history: [],
      contacts: [],
      structures: [],
      members: [],
      roles: [],
    };
    http.expectOne(url + '/a').flush(details);
    await fixture.whenStable();
    const note = root.querySelector('textarea');
    if (!note?.form) throw new Error('Formulaire de suivi introuvable');
    note.value = 'Offre à envoyer';
    note.form.dispatchEvent(new Event('submit', { cancelable: true }));
    const post = http.expectOne(url + '/a/interactions');
    expect(post.request.body).toEqual({
      channel: 'NOTE',
      stage: 'PROSPECT',
      summary: note.value,
    });
    post.flush({ id: 'i' });
    await Promise.resolve();
    TestBed.tick();
    http.expectOne(url).flush([company]);
    http.expectOne(url + '/a').flush({
      ...details,
      history: [
        {
          id: 'i',
          actor: {},
          channel: 'NOTE',
          stage: 'PROSPECT',
          summary: 'Offre à envoyer',
        },
      ],
    });
    await fixture.whenStable();
    expect(root.textContent).toContain('Offre à envoyer');
    http.verify();
  });
});
