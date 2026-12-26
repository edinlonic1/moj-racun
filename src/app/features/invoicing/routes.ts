import { Routes } from '@angular/router';

const list = () => import('./invoice-list.page').then((m) => m.InvoiceListPage);
const partners = () => import('./partners.page').then((m) => m.PartnersPage);

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'sales' },
  { path: 'sales', loadComponent: list, data: { kind: 'sales' } },
  { path: 'purchases', loadComponent: list, data: { kind: 'purchase' } },
  { path: 'customers', loadComponent: partners, data: { kind: 'customer' } },
  { path: 'suppliers', loadComponent: partners, data: { kind: 'supplier' } },
  { path: '**', redirectTo: 'sales' },
];
