import { Component, input } from '@angular/core';
import { Routes, RouterLink } from '@angular/router';
import { platformGuard } from './access';

@Component({
  selector: 'app-access-message',
  imports: [RouterLink],
  template: `<h1>{{ title() }}</h1>
    <p>{{ message() }}</p>
    <a routerLink="/dashboard">Réessayer</a> ·
    <a routerLink="/auth/login">Connexion</a>`,
})
class AccessMessage {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
}

export const appRoutes: Routes = [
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
        path: 'customers',
        title: 'Clients',
        canActivate: [platformGuard],
        loadComponent: () =>
          import('@fe/admin-overview').then((m) => m.Customers),
      },
      {
        path: 'platform/billing/:section',
        title: 'Gestion commerciale',
        canActivate: [platformGuard],
        loadComponent: () => import('@fe/billing').then((m) => m.Billing),
      },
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
