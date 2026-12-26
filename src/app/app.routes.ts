import { Routes } from '@angular/router';
import { canAccess } from './core/auth/guards';
import { Section } from './core/auth/permissions';
import { PortalShellComponent } from './layout/portal-shell';
import { ShellComponent } from './layout/shell';

const feature = (path: string, section: Section, load: () => Promise<{ routes: Routes }>) => ({
  path,
  canMatch: [canAccess(section)],
  loadChildren: () => load().then((m) => m.routes),
});

export const routes: Routes = [
  {
    path: 'portal',
    component: PortalShellComponent,
    canMatch: [canAccess('portal')],
    loadChildren: () => import('./features/portal/routes').then((m) => m.routes),
  },
  {
    path: '',
    component: ShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      feature('dashboard', 'dashboard', () => import('./features/dashboard/routes')),
      feature('clients', 'clients', () => import('./features/clients/routes')),
      feature('accounting', 'accounting', () => import('./features/accounting/routes')),
      feature('invoicing', 'invoicing', () => import('./features/invoicing/routes')),
      feature('banking', 'banking', () => import('./features/banking/routes')),
      feature('tax', 'tax', () => import('./features/tax/routes')),
      feature('payroll', 'payroll', () => import('./features/payroll/routes')),
      feature('assets', 'assets', () => import('./features/assets/routes')),
      feature('documents', 'documents', () => import('./features/documents/routes')),
      feature('tasks', 'tasks', () => import('./features/tasks/routes')),
      feature('calendar', 'calendar', () => import('./features/calendar/routes')),
      feature('grants', 'grants', () => import('./features/grants/routes')),
      feature('assistant', 'assistant', () => import('./features/assistant/routes')),
      feature('integrations', 'integrations', () => import('./features/integrations/routes')),
      feature('reports', 'reports', () => import('./features/reports/routes')),
      feature('settings', 'settings', () => import('./features/settings/routes')),
      feature('admin', 'admin', () => import('./features/admin/routes')),
      { path: 'upgrade/:feature', loadComponent: () => import('./features/upgrade/upgrade.page').then((m) => m.UpgradePage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
