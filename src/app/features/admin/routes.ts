import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./admin.page').then((m) => m.AdminPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: 'overview', loadComponent: () => import('./overview.tab').then((m) => m.OverviewTab) },
      { path: 'firms', loadComponent: () => import('./firms.tab').then((m) => m.FirmsTab) },
      { path: 'plans', loadComponent: () => import('./plans.tab').then((m) => m.PlansTab) },
      { path: 'usage', loadComponent: () => import('./usage.tab').then((m) => m.UsageTab) },
      { path: '**', redirectTo: 'overview' },
    ],
  },
];
