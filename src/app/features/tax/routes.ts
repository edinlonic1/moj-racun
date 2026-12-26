import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'vat' },
  { path: 'vat', loadComponent: () => import('./vat.page').then((m) => m.VatPage) },
  { path: 'calendar', loadComponent: () => import('./calendar.page').then((m) => m.TaxCalendarPage) },
  { path: 'reports', loadComponent: () => import('./tax-reports.page').then((m) => m.TaxReportsPage) },
  { path: '**', redirectTo: 'vat' },
];
