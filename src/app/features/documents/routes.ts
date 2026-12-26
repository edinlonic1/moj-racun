import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./documents.page').then((m) => m.DocumentsPage) },
];
