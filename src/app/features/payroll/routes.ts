import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'employees' },
  { path: 'employees', loadComponent: () => import('./employees.page').then((m) => m.EmployeesPage) },
  { path: 'runs', loadComponent: () => import('./runs.page').then((m) => m.PayrollRunsPage) },
  { path: 'absences', loadComponent: () => import('./absences.page').then((m) => m.AbsencesPage) },
  { path: '**', redirectTo: 'employees' },
];
