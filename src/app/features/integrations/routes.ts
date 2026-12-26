import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./hub.page').then((m) => m.HubPage) },
  { path: ':id', loadComponent: () => import('./detail.page').then((m) => m.DetailPage) },
];
