import { HttpClient } from '@angular/common/http';
import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { AppStore } from '@fe/stores';
import { ADMIN_LAYOUT, ENVIRONMENT_TOKEN } from '@fe/tokens';
import { tap } from 'rxjs';
import { ThemeColors, ThemeService } from './theme-service';

export interface Company {
  id: string;
  name: string;
}
export interface Branding {
  logo: string | null;
  theme: ThemeColors | null;
  canEdit: boolean;
}

@Injectable({ providedIn: 'root' })
export class CompanyBranding {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly themes = inject(ThemeService);
  private readonly admin = inject(ADMIN_LAYOUT);
  private readonly store = inject(AppStore);
  private readonly account = computed(
    () => !this.admin && this.store.user()?.id,
  );
  private readonly prefix = (
    inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX ?? 'api'
  ).replace(/^\/+|\/+$/g, '');
  private readonly url = (this.prefix ? '/' + this.prefix : '') + '/companies';
  readonly companies = signal<Company[]>([]);
  readonly selected = linkedSignal(() =>
    this.companies().length === 1 ? this.companies()[0].id : null,
  );
  readonly routeCompany = computed(() => {
    this.router.lastSuccessfulNavigation();
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    return route.paramMap.get('companyId');
  });
  readonly company = computed(() => {
    const id = this.routeCompany() ?? this.selected();
    return this.companies().find((c) => c.id === id);
  });
  readonly appearance = signal<Branding | null>(null);
  readonly personal = linkedSignal(() => !this.appearance()?.theme);
  readonly failed = signal(false);
  private readonly retryCount = signal(0);

  constructor() {
    effect((cleanup) => {
      const account = this.account();
      this.retryCount();
      this.companies.set([]);
      this.failed.set(false);
      if (!account) return;
      const request = this.http.get<Company[]>(this.url + '/mine').subscribe({
        next: (companies) => this.companies.set(companies),
        error: () => this.failed.set(true),
      });
      cleanup(() => request.unsubscribe());
    });
    effect((cleanup) => {
      const company = this.company();
      this.appearance.set(null);
      if (!company) return;
      this.failed.set(false);
      const request = this.http
        .get<Branding>(this.endpoint(company))
        .subscribe({
          next: (result) => this.appearance.set(result),
          error: () => this.failed.set(true),
        });
      cleanup(() => request.unsubscribe());
    });
    effect(() =>
      this.themes.companyColors.set(
        this.personal() ? null : (this.appearance()?.theme ?? null),
      ),
    );
  }

  retry() {
    this.retryCount.update((n) => n + 1);
  }

  private endpoint(company: Company) {
    return this.url + '/' + encodeURIComponent(company.id) + '/branding';
  }

  save(company: Company, input: Omit<Branding, 'canEdit'>) {
    return this.http.put<Branding>(this.endpoint(company), input).pipe(
      tap((result) => {
        if (this.company() === company) this.appearance.set(result);
      }),
    );
  }
}
