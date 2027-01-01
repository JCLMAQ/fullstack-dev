import { inject } from '@angular/core';
import { CanMatchFn, Route, Router } from '@angular/router';
import { IamAuth } from '@fe/auth';

const anonymous: CanMatchFn = () => !inject(IamAuth).getAccessToken();

const billing = () => import('@fe/billing').then(m => m.Billing);
export const appRoutes: Route[] = [
  {
    path: '',
    canMatch: [anonymous],
    loadComponent: () => import('@fe/layout').then(m => m.Welcome),
    children: [
      { path: 'auth', pathMatch: 'full', redirectTo: 'auth/login' },
      {
        path: 'auth/login',
        data: { embedded: true, titleKey: 'LOGIN.title' },
        loadComponent: () => import('@fe/login').then(m => m.Login),
      },
      {
        path: 'auth/register',
        data: { embedded: true, titleKey: 'REGISTER.title' },
        loadComponent: () => import('@fe/register').then(m => m.Register),
      },
    ],
  },
  {
    path: 'discovery',
    canActivate: [() => !!inject(IamAuth).getAccessToken() || inject(Router).parseUrl('/auth/login')],
    loadComponent: () => import('@fe/layout').then(m => m.Layout),
    children: [{
      path: '',
      title: 'Mes entreprises et démo',
      loadComponent: () => import('./discovery/discovery').then(m => m.Discovery),
    }],
  },
  {
    path: 'company',
    loadComponent: () => import('@fe/layout').then(m => m.Layout),
    children: [
      { path: ':companyId/structures/:structureId/billing', title: 'Licences locales', loadComponent: billing },
      { path: ':companyId/billing/overview', title: 'Abonnement et licences', loadComponent: billing },
    ],
  },
  { path: 'billing', title: 'Facturation', loadComponent: billing },
  {
    path: 'prisma-studio',
    title: 'Prisma Studio',
    loadComponent: () => import('./prisma-studio').then(m => m.PrismaStudio),
  },
  { path: '',
    loadChildren: () => import('@fe/layout').then(m => m.layoutRoutes)
  }
];
