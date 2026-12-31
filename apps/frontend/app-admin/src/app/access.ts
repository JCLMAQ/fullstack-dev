import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { IamAuth } from '@fe/auth';
import { AppStore } from '@fe/stores';
import { catchError, map, of } from 'rxjs';

export const sections = [
  {
    route: 'customers',
    label: 'Clients',
    icon: 'business',
    permission: 'billing.subscription.manage',
  },
  {
    route: 'platform/billing/subscriptions',
    label: 'Abonnements',
    icon: 'description',
    permission: 'billing.subscription.manage',
  },
  {
    route: 'platform/billing/plans',
    label: 'Tarifs',
    icon: 'sell',
    permission: 'billing.catalog.read',
  },
  {
    route: 'platform/billing/invoices',
    label: 'Factures et paiements',
    icon: 'receipt_long',
    permission: 'billing.invoice.read',
  },
];

@Injectable({ providedIn: 'root' })
export class PlatformAccess {
  private readonly store = inject(AppStore);
  readonly permissions = signal<string[]>([]);
  readonly menu = computed(() => [
    { route: 'dashboard', label: 'Tableau de bord', icon: 'dashboard' },
    ...(this.store.user()
      ? sections.filter((s) => this.permissions().includes(s.permission))
      : []),
  ]);
}

export const platformGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  if (!inject(IamAuth).getAccessToken()) return router.parseUrl('/auth/login');
  const access = inject(PlatformAccess);
  const prefix = inject(ENVIRONMENT_TOKEN).API_BACKEND_PREFIX.replace(
    /^\/+|\/+$/g,
    '',
  );
  const section = route.paramMap.get('section');
  const path = section
    ? 'platform/billing/' + section
    : route.routeConfig?.path;
  const required = sections.find((s) => s.route === path);
  const denied = router.parseUrl('/denied');
  if (section && !required) return denied;
  return inject(HttpClient)
    .get<{ permissions: string[] }>(
      (prefix ? '/' + prefix : '') + '/billing/catalog',
    )
    .pipe(
      map(({ permissions }) => {
        access.permissions.set(permissions);
        const allowed = required
          ? permissions.includes(required.permission)
          : sections.some((s) => permissions.includes(s.permission));
        return allowed || denied;
      }),
      catchError((error: HttpErrorResponse) => {
        access.permissions.set([]);
        return of(
          error.status === 401
            ? router.parseUrl('/auth/login')
            : error.status === 403
              ? denied
              : router.parseUrl('/unavailable'),
        );
      }),
    );
};
