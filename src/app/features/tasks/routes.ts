import { Routes } from '@angular/router';
import { canUseFeature } from '../../core/auth/guards';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./tasks.page').then((m) => m.TasksPage) },
  { path: 'automation', canMatch: [canUseFeature('automation')], loadComponent: () => import('./automation.page').then((m) => m.AutomationPage) },
];
