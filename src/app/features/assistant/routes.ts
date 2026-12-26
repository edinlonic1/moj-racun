import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./assistant.page').then((m) => m.AssistantPage) },
];
