import { Feature, Section } from '../core/auth/permissions';

export interface NavItem {
  key: string; // i18n key under nav.*
  icon: string;
  route?: string;
  section: Section;
  children?: { key: string; route: string }[];
}

export const NAV: NavItem[] = [
  { key: 'dashboard', icon: 'layout-dashboard', route: '/dashboard', section: 'dashboard' },
  { key: 'clients', icon: 'building-2', route: '/clients', section: 'clients' },
  {
    key: 'accounting',
    icon: 'book-open',
    section: 'accounting',
    children: [
      { key: 'generalLedger', route: '/accounting/ledger' },
      { key: 'journalEntries', route: '/accounting/journal' },
      { key: 'chartOfAccounts', route: '/accounting/accounts' },
      { key: 'trialBalance', route: '/accounting/trial-balance' },
      { key: 'financialStatements', route: '/accounting/statements' },
    ],
  },
  {
    key: 'invoicing',
    icon: 'receipt',
    section: 'invoicing',
    children: [
      { key: 'salesInvoices', route: '/invoicing/sales' },
      { key: 'purchaseInvoices', route: '/invoicing/purchases' },
      { key: 'customers', route: '/invoicing/customers' },
      { key: 'suppliers', route: '/invoicing/suppliers' },
    ],
  },
  {
    key: 'banking',
    icon: 'landmark',
    section: 'banking',
    children: [
      { key: 'bankAccounts', route: '/banking/accounts' },
      { key: 'transactions', route: '/banking/transactions' },
      { key: 'reconciliation', route: '/banking/reconciliation' },
      { key: 'cashRegister', route: '/banking/cash' },
    ],
  },
  {
    key: 'tax',
    icon: 'percent',
    section: 'tax',
    children: [
      { key: 'vat', route: '/tax/vat' },
      { key: 'taxCalendar', route: '/tax/calendar' },
      { key: 'taxReports', route: '/tax/reports' },
    ],
  },
  {
    key: 'payroll',
    icon: 'users',
    section: 'payroll',
    children: [
      { key: 'employees', route: '/payroll/employees' },
      { key: 'payrollRuns', route: '/payroll/runs' },
      { key: 'absences', route: '/payroll/absences' },
    ],
  },
  { key: 'assets', icon: 'package', route: '/assets', section: 'assets' },
  { key: 'documents', icon: 'folder-open', route: '/documents', section: 'documents' },
  { key: 'tasks', icon: 'list-checks', route: '/tasks', section: 'tasks' },
  { key: 'calendar', icon: 'calendar-days', route: '/calendar', section: 'calendar' },
  { key: 'grants', icon: 'gift', route: '/grants', section: 'grants' },
  { key: 'assistant', icon: 'sparkles', route: '/assistant', section: 'assistant' },
  { key: 'integrations', icon: 'plug', route: '/integrations', section: 'integrations' },
  { key: 'reports', icon: 'bar-chart-3', route: '/reports', section: 'reports' },
  { key: 'admin', icon: 'shield', route: '/admin', section: 'admin' },
  { key: 'settings', icon: 'settings', route: '/settings', section: 'settings' },
];

export const PORTAL_NAV: { key: string; icon: string; route: string; feature?: Feature }[] = [
  { key: 'home', icon: 'house', route: '/portal' },
  { key: 'requests', icon: 'inbox', route: '/portal/requests' },
  { key: 'documents', icon: 'folder-open', route: '/portal/documents' },
  { key: 'invoices', icon: 'receipt', route: '/portal/invoices' },
  { key: 'reports', icon: 'bar-chart-3', route: '/portal/reports', feature: 'reports' },
  { key: 'grants', icon: 'gift', route: '/portal/grants', feature: 'grants' },
  { key: 'messages', icon: 'messages-square', route: '/portal/messages' },
  { key: 'profile', icon: 'building-2', route: '/portal/profile' },
];
