import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./clients-list.page').then((m) => m.ClientsListPage) },
  { path: ':id', loadComponent: () => import('./client-detail.page').then((m) => m.ClientDetailPage) },
];
