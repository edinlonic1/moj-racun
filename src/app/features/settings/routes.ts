import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./settings.page').then((m) => m.SettingsPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'profile' },
      { path: 'profile', loadComponent: () => import('./profile.tab').then((m) => m.ProfileTab) },
      { path: 'office', loadComponent: () => import('./office.tab').then((m) => m.OfficeTab) },
      { path: 'users', loadComponent: () => import('./users.tab').then((m) => m.UsersTab) },
      { path: 'tax-rules', loadComponent: () => import('./tax-rules.tab').then((m) => m.TaxRulesTab) },
      { path: 'subscription', loadComponent: () => import('./subscription.tab').then((m) => m.SubscriptionTab) },
      { path: 'audit', loadComponent: () => import('./audit.tab').then((m) => m.AuditTab) },
      { path: 'security', loadComponent: () => import('./security.tab').then((m) => m.SecurityTab) },
      { path: 'demo-data', loadComponent: () => import('./demo-data.tab').then((m) => m.DemoDataTab) },
      { path: '**', redirectTo: 'profile' },
    ],
  },
];
