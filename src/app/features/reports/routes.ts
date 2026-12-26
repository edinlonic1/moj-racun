import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./reports.page').then((m) => m.ReportsPage) },
  { path: '**', redirectTo: '' },
];
