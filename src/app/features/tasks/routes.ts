import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./tasks.page').then((m) => m.TasksPage) },
  { path: 'automation', loadComponent: () => import('./automation.page').then((m) => m.AutomationPage) },
];
