import { inject } from '@angular/core';
import { CanMatchFn, Route } from '@angular/router';
import { IamAuth } from '@fe/auth';

const anonymous: CanMatchFn = () => !inject(IamAuth).getAccessToken();

const billing = () => import('@fe/billing').then(m => m.Billing);
export const appRoutes: Route[] = [
  {
    path: '',
    pathMatch: 'full',
    canMatch: [anonymous],
    loadComponent: () => import('@fe/layout').then(m => m.Welcome),
  },
  { path: 'company/:companyId/structures/:structureId/billing', title: 'Licences locales', loadComponent: billing },
  { path: 'billing', title: 'Facturation', loadComponent: billing },
  { path: 'company/:companyId/billing/overview', title: 'Abonnement et licences', loadComponent: billing },
  {
    path: 'prisma-studio',
    title: 'Prisma Studio',
    loadComponent: () => import('./prisma-studio').then(m => m.PrismaStudio),
  },
  { path: '',
    loadChildren: () => import('@fe/layout').then(m => m.layoutRoutes)
  }
];
