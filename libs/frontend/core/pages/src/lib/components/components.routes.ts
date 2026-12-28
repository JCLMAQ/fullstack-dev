import { Routes } from '@angular/router';

const loadButtons = () => import('./buttons/buttons.component');

export const componentsRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./components.component'),
  },
  {
    path: 'buttons',
    children: [
      { path: '', loadComponent: loadButtons },
      {
        path: 'button-types',
        loadComponent: loadButtons,
        data: { section: 'types' },
      },
      {
        path: 'button-toggle',
        loadComponent: loadButtons,
        data: { section: 'toggle' },
      },
    ],
  },
  {
    path: 'dialog',
    loadComponent: () => import('./dialog/dialog.component'),
  },
  {
    path: 'inputs',
    loadComponent: () => import('./inputs/inputs.component'),
  },
  {
    path: 'panels',
    loadComponent: () => import('./panels/panels.component'),
  },
  {
    path: 'progress',
    loadComponent: () => import('./progress/progress.component'),
  },
  {
    path: 'stepper',
    loadComponent: () => import('./stepper/stepper.component'),
  },
  {
    path: 'table',
    loadComponent: () => import('./table/table.component'),
  },
  {
    path: 'tabs',
    loadComponent: () => import('./tabs/tabs.component'),
  },
];
