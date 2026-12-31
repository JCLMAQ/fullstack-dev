import { Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Routes, RouterLink } from '@angular/router';
import { IamAuth } from '@fe/auth';
import { platformGuard } from './access';

@Component({
  selector: 'app-access-message',
  imports: [RouterLink, MatButtonModule, MatCardModule],
  styles: `
    mat-card {
      max-width: 32rem;
      margin: 3rem auto;
    }
    h1 {
      font: var(--mat-sys-headline-medium);
      margin: 0;
    }
    mat-card-actions {
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
  template: `
    <mat-card appearance="outlined">
      <mat-card-header
        ><h1 mat-card-title>{{ title() }}</h1></mat-card-header
      >
      <mat-card-content
        ><p>{{ message() }}</p></mat-card-content
      >
      <mat-card-actions>
        <a matButton="filled" routerLink="/dashboard">Réessayer</a>
        <a matButton routerLink="/auth/login">Connexion</a>
      </mat-card-actions>
    </mat-card>
  `,
})
class AccessMessage {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
}

export const appRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('@fe/layout').then((m) => m.Welcome),
  },
  // The shared login uses this destination for both success and cancellation.
  {
    path: 'pages/home',
    pathMatch: 'full',
    redirectTo: () => (inject(IamAuth).getAccessToken() ? '/dashboard' : '/'),
  },
  {
    path: '',
    loadComponent: () => import('@fe/layout').then((m) => m.Layout),
    children: [
      {
        path: 'auth',
        loadChildren: () =>
          import('@fe/auth-screens').then((m) => m.authScreenRoutes),
      },
      {
        path: 'denied',
        component: AccessMessage,
        data: {
          title: 'Accès refusé',
          message: 'Ce compte ne dispose pas des droits nécessaires.',
        },
      },
      {
        path: 'unavailable',
        component: AccessMessage,
        data: {
          title: 'Service indisponible',
          message: 'Impossible de vérifier vos droits pour le moment.',
        },
      },
      {
        path: 'dashboard',
        title: 'Administration',
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-overview').then((m) => m.Overview),
      },
      {
        path: 'companies',
        title: 'Entreprises',
        data: { mode: 'companies' },
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-overview').then((m) => m.Directory),
      },
      {
        path: 'customers',
        title: 'Clients',
        data: { mode: 'customers' },
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-overview').then((m) => m.Directory),
      },
      {
        path: 'settings',
        title: 'Configuration de la facturation',
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-billing').then((m) => m.Settings),
      },
      {
        path: 'subscribers',
        title: 'Entreprises abonnées',
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-overview').then((m) => m.Customers),
      },
      {
        path: 'platform/billing/plans',
        title: 'Tarifs',
        canActivate: [platformGuard],
        loadComponent: () => import('@fe/admin-billing').then((m) => m.Plans),
      },
      {
        path: 'platform/billing/subscriptions',
        title: 'Abonnements et licences',
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-billing').then((m) => m.Subscriptions),
      },
      {
        path: 'platform/billing/invoices',
        title: 'Factures',
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-billing').then((m) => m.Invoices),
      },
      {
        path: 'platform/billing/payments',
        title: 'Paiements',
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-billing').then((m) => m.Payments),
      },
      { path: 'platform/billing/:section', redirectTo: 'denied' },
      {
        path: 'notifications',
        title: 'Notifications',
        canActivate: [platformGuard],
        loadComponent: () => import('@fe/layout').then((m) => m.BillingNotices),
      },
      { path: '**', redirectTo: 'dashboard' },
    ],
  },
];
