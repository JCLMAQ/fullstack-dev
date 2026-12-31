import { Route } from '@angular/router';
import { Layout } from './layout/layout';
export const layoutRoutes: Route[] = [
  {
    path: '',
    component: Layout,
children: [
      {
        path: 'notifications',
        title: 'Notifications',
        loadComponent: () => import('./services/notifications/billing-notices').then(m=>m.BillingNotices),
      },
      {
        path: '',
        redirectTo: 'pages/home',
        pathMatch: 'full',
      },
      {
        path: 'pages',
        loadChildren: () => import('@fe/pages').then((m) => m.pagesRoutes),
      },
      // {
      //   path: 'auth',
      //   loadChildren: () => import('@fe/auth').then((m) => m.authRoutes),
      // },
      {
        path: 'auth',
        loadChildren: () =>
          import('@fe/auth-screens').then((m) => m.authScreenRoutes),
      },
      {
        path: 'users',
        loadChildren: () => import('@fe/user').then((m) => m.userRoutes),
      },
      {
        path: 'todos',
        loadChildren: () => import('@fe/todo').then((m) => m.todoRoutes),
      },
      {
        path: 'phones',
        loadChildren: () => import('@fe/phone').then((m) => m.phoneRoutes),
      },
      {
        path: 'tags',
        loadChildren: () => import('@fe/tag').then((m) => m.tagRoutes),
      },
      {
        path: 'dictionary',
        loadChildren: () => import('@fe/dictionary').then((m) => m.dictionaryRoutes),
      },
      {
        path: 'shop',
        loadChildren: () => import('@fe/shop').then(m => m.shopRoutes),
      },
      {
        path: 'components',
        loadChildren: () => import('@fe/pages').then((m) => m.componentsRoutes),
      },
      {
        path: 'dashboard',
        loadChildren: () =>
          import('@fe/dashboard').then((m) => m.dashboardRoutes),
          // canActivate: [isUserAuthenticated],
      },
      // {
      //   path: 'files',
      //   loadChildren: () =>
      //     import('@fe/file-mgt').then(
      //       (m) => m.fileMgtRoutes
      //     ),
      // }
    ],
  }


];
