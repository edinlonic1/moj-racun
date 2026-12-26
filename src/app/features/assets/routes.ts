import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./assets.page').then((m) => m.AssetsPage) },
  { path: '**', redirectTo: '' },
];
