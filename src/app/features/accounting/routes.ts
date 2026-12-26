import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'ledger' },
  { path: 'ledger', loadComponent: () => import('./ledger.page').then((m) => m.LedgerPage) },
  { path: 'journal', loadComponent: () => import('./journal.page').then((m) => m.JournalPage) },
  { path: 'accounts', loadComponent: () => import('./accounts.page').then((m) => m.AccountsPage) },
  {
    path: 'trial-balance',
    loadComponent: () => import('./trial-balance.page').then((m) => m.TrialBalancePage),
  },
  {
    path: 'statements',
    loadComponent: () => import('./statements.page').then((m) => m.StatementsPage),
  },
  { path: '**', redirectTo: 'ledger' },
];
