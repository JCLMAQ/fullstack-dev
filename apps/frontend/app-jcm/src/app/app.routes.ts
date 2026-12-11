import { Route } from '@angular/router';

export const appRoutes: Route[] = [
  {
    path: 'prisma-studio',
    title: 'Prisma Studio',
    loadComponent: () => import('./prisma-studio').then(m => m.PrismaStudio),
  },
  { path: '',
    loadChildren: () => import('@fe/layout').then(m => m.layoutRoutes)
  }
];
