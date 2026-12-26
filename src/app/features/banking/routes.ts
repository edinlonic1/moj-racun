import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'accounts' },
  { path: 'accounts', loadComponent: () => import('./accounts.page').then((m) => m.BankAccountsPage) },
  { path: 'transactions', loadComponent: () => import('./transactions.page').then((m) => m.TransactionsPage) },
  { path: 'reconciliation', loadComponent: () => import('./reconciliation.page').then((m) => m.ReconciliationPage) },
  { path: 'cash', loadComponent: () => import('./cash.page').then((m) => m.CashPage) },
  { path: '**', redirectTo: 'accounts' },
];
