import { Role } from '../data/models';

/** Navigation sections / feature areas guarded by simulated RBAC. */
export type Section =
  | 'dashboard'
  | 'clients'
  | 'accounting'
  | 'invoicing'
  | 'banking'
  | 'tax'
  | 'payroll'
  | 'assets'
  | 'documents'
  | 'tasks'
  | 'calendar'
  | 'grants'
  | 'assistant'
  | 'integrations'
  | 'reports'
  | 'settings'
  | 'admin'
  | 'portal';

/** Fine-grained actions checked inside features. */
export type Action =
  | 'client.edit'
  | 'client.archive'
  | 'journal.post'
  | 'journal.reverse'
  | 'invoice.issue'
  | 'payroll.approve'
  | 'document.approve'
  | 'integration.manage'
  | 'subscription.manage'
  | 'automation.manage'
  | 'settings.manage';

const STAFF_ALL: Section[] = [
  'dashboard',
  'clients',
  'accounting',
  'invoicing',
  'banking',
  'tax',
  'payroll',
  'assets',
  'documents',
  'tasks',
  'calendar',
  'grants',
  'assistant',
  'integrations',
  'reports',
  'settings',
];

export const ROLE_SECTIONS: Record<Role, Section[]> = {
  platform_admin: ['admin', 'settings'],
  office_owner: STAFF_ALL,
  senior_accountant: STAFF_ALL.filter((s) => s !== 'integrations'),
  accountant: STAFF_ALL.filter((s) => s !== 'integrations' && s !== 'reports'),
  assistant: [
    'dashboard',
    'clients',
    'documents',
    'tasks',
    'calendar',
    'grants',
    'assistant',
    'settings',
  ],
  client_owner: ['portal'],
  client_employee: ['portal'],
};

export const ROLE_ACTIONS: Record<Role, Action[]> = {
  platform_admin: ['subscription.manage', 'settings.manage'],
  office_owner: [
    'client.edit',
    'client.archive',
    'journal.post',
    'journal.reverse',
    'invoice.issue',
    'payroll.approve',
    'document.approve',
    'integration.manage',
    'subscription.manage',
    'automation.manage',
    'settings.manage',
  ],
  senior_accountant: [
    'client.edit',
    'journal.post',
    'journal.reverse',
    'invoice.issue',
    'payroll.approve',
    'document.approve',
    'automation.manage',
  ],
  accountant: ['client.edit', 'journal.post', 'invoice.issue', 'document.approve'],
  assistant: [],
  client_owner: [],
  client_employee: [],
};

export function isClientRole(role: Role): boolean {
  return role === 'client_owner' || role === 'client_employee';
}
