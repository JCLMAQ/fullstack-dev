import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ENVIRONMENT_TOKEN } from '@fe/tokens';
import { IamAuth } from '@fe/auth';
import { AppStore } from '@fe/stores';
import { catchError, map, of } from 'rxjs';

export const sections = [
  {
    route: 'companies',
    label: 'Entreprises',
    icon: 'business',
    permission: 'crm.manage',
  },
  {
    route: 'customers',
    label: 'Clients',
    icon: 'contacts',
    permission: 'crm.manage',
  },
  {
    route: 'subscribers',
    label: 'Entreprises abonnées',
    icon: 'groups',
    permission: 'billing.subscription.manage',
  },
  {
    route: 'platform/billing/subscriptions',
    label: 'Abonnements et licences',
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
    label: 'Factures',
    icon: 'receipt_long',
    permission: 'billing.invoice.read',
  },
  {
    route: 'platform/billing/payments',
    label: 'Paiements',
    icon: 'payments',
    permission: 'billing.invoice.read',
  },
  {
    route: 'settings',
    label: 'Configuration',
    icon: 'settings',
    permission: 'billing.invoice.read',
    extra: 'billing.tax.manage',
  },
];

function allowedSection(
  section: (typeof sections)[number],
  permissions: string[],
) {
  return (
    permissions.includes(section.permission) &&
    (!section.extra || permissions.includes(section.extra))
  );
}

@Injectable({ providedIn: 'root' })
export class PlatformAccess {
  private readonly store = inject(AppStore);
  readonly permissions = signal<string[]>([]);
  readonly menu = computed(() => [
    { route: 'dashboard', label: 'Tableau de bord', icon: 'dashboard' },
    ...(this.store.user()
      ? sections.filter(
          (s) =>
            allowedSection(s, this.permissions()) &&
            !(
              s.route === 'subscribers' &&
              this.permissions().includes('crm.manage')
            ),
        )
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
  const path = route.routeConfig?.path;
  const required = sections.find((s) => s.route === path);
  const denied = router.parseUrl('/denied');
  if (!required && path !== 'dashboard' && path !== 'notifications')
    return denied;
  return inject(HttpClient)
    .get<{ permissions: string[] }>(
      (prefix ? '/' + prefix : '') + '/billing/catalog',
    )
    .pipe(
      map(({ permissions }) => {
        access.permissions.set(permissions);
        const allowed = required
          ? allowedSection(required, permissions)
          : sections.some((s) => allowedSection(s, permissions));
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
