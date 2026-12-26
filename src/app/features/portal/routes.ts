import { canUseFeature } from '../../core/auth/guards';
import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./home.page').then((m) => m.PortalHomePage) },
  { path: 'requests', loadComponent: () => import('./requests.page').then((m) => m.PortalRequestsPage) },
  { path: 'documents', loadComponent: () => import('./documents.page').then((m) => m.PortalDocumentsPage) },
  { path: 'invoices', loadComponent: () => import('./invoices.page').then((m) => m.PortalInvoicesPage) },
  { path: 'reports', canMatch: [canUseFeature('reports')], loadComponent: () => import('./reports.page').then((m) => m.PortalReportsPage) },
  { path: 'grants', canMatch: [canUseFeature('grants')], loadComponent: () => import('./grants.page').then((m) => m.PortalGrantsPage) },
  { path: 'messages', loadComponent: () => import('./messages.page').then((m) => m.PortalMessagesPage) },
  { path: 'profile', loadComponent: () => import('./profile.page').then((m) => m.PortalProfilePage) },
  { path: '**', redirectTo: '' },
];
