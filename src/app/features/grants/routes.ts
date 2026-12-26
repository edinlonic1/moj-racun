import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./grants.page').then((m) => m.GrantsPage) },
  {
    path: ':id',
    loadComponent: () => import('./grant-detail.page').then((m) => m.GrantDetailPage),
  },
];
