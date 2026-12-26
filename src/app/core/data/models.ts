// Domain model for the MojRacun demo. All money is integer minor units (feninga/cents) — see money.ts.
// Dates are ISO strings: 'YYYY-MM-DD' for calendar dates, full ISO for timestamps.

export type Id = string;
export type Cents = number;
export type IsoDate = string;
export type IsoDateTime = string;
export type Currency = 'BAM' | 'EUR';
export type Lang = 'bs-BA' | 'en-US';

/** Content text that is data, not UI chrome (grant titles, demo notes). */
export interface LocalizedText {
  bs: string;
  en: string;
}

// ---------- Tenancy & users ----------

export type PlanId = 'starter' | 'professional' | 'business' | 'enterprise';
export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'cancelled';

export interface Office {
  id: Id;
  name: string;
  city: string;
  address: string;
  jib: string;
  email: string;
  phone: string;
  plan: PlanId;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt?: IsoDate;
  createdAt: IsoDate;
  storageUsedMb: number;
  aiCreditsUsed: number;
  aiCreditsLimit: number;
  brandColor: string;
}

export type Role =
  | 'platform_admin'
  | 'office_owner'
  | 'senior_accountant'
  | 'accountant'
  | 'assistant'
  | 'client_owner'
  | 'client_employee';

export interface User {
  id: Id;
  name: string;
  email: string;
  role: Role;
  /** Offices this user may act in (accounting staff). Empty for platform admin and client users. */
  officeIds: Id[];
  /** Linked staff record for office users. */
  employeeId?: Id;
  /** Business client this user belongs to (client roles only). */
  clientId?: Id;
}

/** Staff of an accounting office. */
export interface Employee {
  id: Id;
  officeId: Id;
  name: string;
  title: string;
  role: Exclude<Role, 'platform_admin' | 'client_owner' | 'client_employee'>;
  email: string;
  phone: string;
  hourlyRate: Cents;
  color: string;
}

// ---------- Clients / CRM ----------

export type ClientStatus = 'active' | 'onboarding' | 'suspended' | 'archived';
export type LegalForm = 'doo' | 'dd' | 'sp' | 'obrt' | 'udruzenje' | 'zadruga';
export type CompanySize = 'micro' | 'small' | 'medium' | 'large';
export type Industry =
  | 'trade'
  | 'construction'
  | 'food'
  | 'energy'
  | 'consulting'
  | 'it'
  | 'agriculture'
  | 'tourism'
  | 'manufacturing'
  | 'transport'
  | 'healthcare'
  | 'wood';

export interface Client {
  id: Id;
  officeId: Id;
  name: string;
  jib: string; // 13 digits
  vatNumber: string | null; // PDV broj, 12 digits; null when not in VAT system
  industry: Industry;
  legalForm: LegalForm;
  size: CompanySize;
  city: string;
  municipality: string;
  canton: string; // e.g. 'USK'
  entity: 'FBiH' | 'RS' | 'BD';
  address: string;
  contactPerson: string;
  phone: string;
  email: string;
  monthlyFee: Cents;
  accountantId: Id;
  status: ClientStatus;
  foundedYear: number;
  employeesCount: number;
  ownerGender: 'f' | 'm';
  ownerAge: number;
  annualRevenue: Cents;
  services: AccountingService[];
  tags: string[];
  createdAt: IsoDate;
  notes: string;
}

export type AccountingService =
  'bookkeeping' | 'payroll' | 'vat' | 'annual_statements' | 'consulting' | 'grants';

export interface Contract {
  id: Id;
  clientId: Id;
  number: string;
  title: string;
  startDate: IsoDate;
  endDate: IsoDate | null;
  monthlyFee: Cents;
  services: AccountingService[];
  status: 'active' | 'expired' | 'draft';
}

export interface Message {
  id: Id;
  clientId: Id;
  from: 'office' | 'client';
  authorName: string;
  body: string;
  at: IsoDateTime;
  read: boolean;
}

/** Business partner of a client (their customer or supplier). */
export interface Partner {
  id: Id;
  clientId: Id;
  name: string;
  kind: 'customer' | 'supplier';
  jib: string;
  city: string;
  email: string;
}

/** A client's own employee (payroll subject). */
export interface ClientEmployee {
  id: Id;
  clientId: Id;
  name: string;
  position: string;
  grossSalary: Cents;
  startDate: IsoDate;
  active: boolean;
}

// ---------- Invoicing ----------

export type InvoiceKind = 'sales' | 'purchase';
export type InvoiceStatus =
  'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitPrice: Cents;
  vatRate: number; // percent, from TaxRule
  discountPct: number;
}

export interface Invoice {
  id: Id;
  clientId: Id;
  kind: InvoiceKind;
  number: string;
  partnerId: Id;
  issueDate: IsoDate;
  dueDate: IsoDate;
  currency: Currency;
  lines: InvoiceLine[];
  status: InvoiceStatus;
  paidAmount: Cents;
  journalEntryId?: Id;
  documentId?: Id;
  note: string;
}

/** Configurable demo tax rule; rates are date-bounded so history/future can differ. */
export interface TaxRule {
  id: Id;
  code: string; // 'PDV17'
  name: LocalizedText;
  rate: number;
  validFrom: IsoDate;
  validTo: IsoDate | null;
}

// ---------- Accounting ----------

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense' | 'off_balance';

export interface Account {
  code: string; // unique
  name: LocalizedText;
  type: AccountType;
  parentCode: string | null;
  nature: 'debit' | 'credit';
  active: boolean;
  /** Only leaf (analytic) accounts accept postings. */
  postable: boolean;
}

export type JournalStatus = 'draft' | 'posted' | 'reversed';

export interface JournalLine {
  accountCode: string;
  debit: Cents;
  credit: Cents;
  description: string;
}

export interface JournalEntry {
  id: Id;
  clientId: Id;
  number: string;
  date: IsoDate;
  description: string;
  source: {
    type: 'invoice' | 'bank' | 'payroll' | 'document' | 'manual' | 'depreciation' | 'opening';
    id?: Id;
  };
  status: JournalStatus;
  lines: JournalLine[];
  reversalOfId?: Id;
  reversedById?: Id;
  createdBy: Id;
  createdAt: IsoDateTime;
  postedAt?: IsoDateTime;
}

// ---------- Banking ----------

export interface BankAccount {
  id: Id;
  clientId: Id;
  bank: string;
  iban: string;
  currency: Currency;
  openingBalance: Cents;
  connectorId?: string;
}

export interface BankTransaction {
  id: Id;
  bankAccountId: Id;
  clientId: Id;
  date: IsoDate;
  description: string;
  counterparty: string;
  reference: string;
  amount: Cents; // + inflow, - outflow
  status: 'unmatched' | 'matched' | 'ignored';
  matchedInvoiceId?: Id;
  journalEntryId?: Id;
  statementId?: string;
}

export interface CashEntry {
  id: Id;
  clientId: Id;
  date: IsoDate;
  number: string;
  description: string;
  amount: Cents; // + receipt, - payout
}

// ---------- Documents ----------

export type DocumentCategory =
  | 'purchase_invoice'
  | 'sales_invoice'
  | 'bank_statement'
  | 'contract'
  | 'payroll'
  | 'tax'
  | 'registration'
  | 'grant_application'
  | 'other';

export type DocumentStatus = 'uploaded' | 'processing' | 'review' | 'approved' | 'archived';

export interface OcrResult {
  supplier: string;
  supplierJib: string;
  invoiceNumber: string;
  issueDate: IsoDate;
  dueDate: IsoDate;
  taxBase: Cents;
  vat: Cents;
  total: Cents;
  currency: Currency;
  suggestedAccountCode: string;
  confidence: number; // 0..1
  fieldConfidence: Record<string, number>;
}

export interface DocumentVersion {
  version: number;
  at: IsoDateTime;
  by: string;
  note: string;
  sizeKb: number;
}

export interface DocumentFile {
  id: Id;
  officeId: Id;
  clientId: Id;
  name: string;
  category: DocumentCategory;
  mime: string;
  sizeKb: number;
  uploadedAt: IsoDateTime;
  uploadedBy: string;
  source: 'office' | 'portal' | 'email' | 'integration';
  status: DocumentStatus;
  tags: string[];
  versions: DocumentVersion[];
  access: 'office' | 'shared_with_client' | 'restricted';
  ocr?: OcrResult;
  journalEntryId?: Id;
  requestId?: Id;
}

export interface DocumentRequest {
  id: Id;
  clientId: Id;
  taskId: Id;
  title: string;
  category: DocumentCategory;
  requestedAt: IsoDateTime;
  dueDate: IsoDate;
  requestedById: Id;
  status: 'open' | 'fulfilled';
  documentId?: Id;
}

// ---------- Tasks ----------

export type TaskStatus = 'new' | 'in_progress' | 'waiting_client' | 'review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface TaskComment {
  id: Id;
  author: string;
  body: string;
  at: IsoDateTime;
}

export interface TaskHistory {
  at: IsoDateTime;
  actor: string;
  /** i18n key under 'taskHistory.*' with params */
  key: string;
  params?: Record<string, string>;
}

export interface Task {
  id: Id;
  officeId: Id;
  clientId: Id | null;
  title: string;
  description: string;
  assigneeId: Id;
  priority: TaskPriority;
  dueDate: IsoDate;
  status: TaskStatus;
  checklist: { id: Id; label: string; done: boolean }[];
  comments: TaskComment[];
  documentIds: Id[];
  history: TaskHistory[];
  createdAt: IsoDateTime;
  source: 'manual' | 'automation' | 'request' | 'deadline';
}

export interface AutomationRule {
  id: Id;
  officeId: Id;
  name: string;
  enabled: boolean;
  trigger: 'document_uploaded' | 'invoice_overdue' | 'deadline_approaching' | 'grant_matched';
  conditions: { field: string; op: 'eq' | 'neq' | 'gt' | 'lt'; value: string }[];
  actions: { type: 'create_task' | 'notify' | 'categorize' | 'email_client'; value: string }[];
  runs: number;
}

export interface TimeEntry {
  id: Id;
  employeeId: Id;
  clientId: Id;
  date: IsoDate;
  hours: number;
  service: AccountingService;
}

// ---------- Tax ----------

export type ObligationType =
  | 'pdv_return' // PDV prijava (UIO)
  | 'mip_1023' // mjesečna prijava poreza i doprinosa
  | 'gip_1022' // godišnja prijava
  | 'cit_return' // porez na dobit
  | 'annual_statements' // finansijski izvještaji (FIA)
  | 'statistics';

export interface TaxDeadline {
  id: Id;
  clientId: Id;
  type: ObligationType;
  period: string; // '2026-11'
  dueDate: IsoDate;
  responsibleId: Id;
  status: 'pending' | 'in_progress' | 'submitted';
}

// ---------- Payroll ----------

export interface PayrollLine {
  employeeId: Id;
  gross: Cents;
  pensionEmployee: Cents;
  healthEmployee: Cents;
  unemploymentEmployee: Cents;
  personalAllowance: Cents;
  taxBase: Cents;
  incomeTax: Cents;
  net: Cents;
  employerContributions: Cents;
}

export interface PayrollRun {
  id: Id;
  clientId: Id;
  period: string; // 'YYYY-MM'
  status: 'draft' | 'calculated' | 'approved' | 'paid';
  lines: PayrollLine[];
  createdAt: IsoDateTime;
}

export interface Absence {
  id: Id;
  employeeId: Id;
  clientId: Id;
  type: 'vacation' | 'sick' | 'unpaid' | 'other';
  from: IsoDate;
  to: IsoDate;
  status: 'requested' | 'approved' | 'rejected';
}

// ---------- Fixed assets ----------

export interface FixedAsset {
  id: Id;
  clientId: Id;
  inventoryNo: string;
  name: string;
  category: 'buildings' | 'vehicles' | 'equipment' | 'it' | 'furniture' | 'intangible';
  acquisitionDate: IsoDate;
  cost: Cents;
  depreciationRatePct: number; // straight-line, yearly
  status: 'active' | 'disposed';
}

// ---------- MojPoticaj ----------

export type GrantCategory =
  | 'employment'
  | 'sme'
  | 'youth'
  | 'women'
  | 'energy'
  | 'digital'
  | 'agriculture'
  | 'equipment'
  | 'tourism'
  | 'export';

export interface GrantEligibility {
  entities: Client['entity'][];
  cantons: string[] | null; // null = any
  municipalities: string[] | null;
  industries: Industry[] | null;
  legalForms: LegalForm[] | null;
  sizes: CompanySize[] | null;
  minEmployees: number | null;
  maxEmployees: number | null;
  minBusinessAgeYears: number | null;
  maxBusinessAgeYears: number | null;
  womenOwned: boolean;
  youthOwned: boolean; // owner <= 35
  vatRegisteredRequired: boolean;
}

export interface Grant {
  id: Id;
  title: LocalizedText;
  institution: string;
  area: LocalizedText;
  category: GrantCategory;
  summary: LocalizedText;
  amountMin: Cents;
  amountMax: Cents;
  cofinancingPct: number;
  publishedAt: IsoDate;
  deadline: IsoDate;
  eligibility: GrantEligibility;
  criteria: LocalizedText[];
  requiredDocuments: LocalizedText[];
  sourceUrl: string;
  totalBudget: Cents;
}

export type ApplicationStatus =
  'interested' | 'eligibility' | 'preparing' | 'submitted' | 'approved' | 'rejected';

export interface GrantApplication {
  id: Id;
  officeId: Id;
  grantId: Id;
  clientId: Id;
  status: ApplicationStatus;
  assigneeId: Id;
  amountRequested: Cents;
  notes: string;
  updatedAt: IsoDateTime;
  clientNotified: boolean;
  history: { at: IsoDateTime; status: ApplicationStatus; actor: string }[];
}

// ---------- Integrations ----------

export type ConnectionStatus =
  'available' | 'connected' | 'not_connected' | 'requires_configuration' | 'error';

export interface SyncLog {
  id: Id;
  at: IsoDateTime;
  level: 'info' | 'warning' | 'error';
  /** i18n key under 'integrations.log.*' */
  key: string;
  params?: Record<string, string>;
}

export interface IntegrationConnection {
  connectorId: string;
  officeId: Id;
  status: ConnectionStatus;
  enabled: boolean;
  lastSyncAt: IsoDateTime | null;
  lastSuccessAt: IsoDateTime | null;
  /** Non-secret settings only. Secrets are never persisted in the demo. */
  settings: Record<string, string>;
  mappings: { source: string; target: string }[];
  logs: SyncLog[];
}

// ---------- Activity, notifications ----------

export type ActivityType =
  | 'invoice_received'
  | 'invoice_issued'
  | 'document_uploaded'
  | 'client_added'
  | 'task_completed'
  | 'grant_discovered'
  | 'payment_received'
  | 'deadline_approaching'
  | 'entry_posted'
  | 'integration_synced'
  | 'request_fulfilled';

export interface Activity {
  id: Id;
  officeId: Id;
  clientId: Id | null;
  type: ActivityType;
  /** Free params interpolated into the 'activity.<type>' translation. */
  params: Record<string, string>;
  at: IsoDateTime;
  actor: string;
}

export interface AppNotification {
  id: Id;
  officeId: Id;
  /** null = office staff; otherwise visible to that client's portal users */
  clientId: Id | null;
  /** i18n key under 'notifications.*' */
  key: string;
  params: Record<string, string>;
  link: string | null;
  at: IsoDateTime;
  read: boolean;
}

export interface AuditEntry {
  id: Id;
  officeId: Id | null;
  at: IsoDateTime;
  userId: Id;
  action: string;
  target: string;
}

// ---------- Whole persisted state ----------

export interface DemoState {
  version: number;
  seededAt: IsoDateTime;
  offices: Office[];
  users: User[];
  employees: Employee[];
  clients: Client[];
  contracts: Contract[];
  messages: Message[];
  partners: Partner[];
  clientEmployees: ClientEmployee[];
  invoices: Invoice[];
  taxRules: TaxRule[];
  accounts: Account[];
  journalEntries: JournalEntry[];
  bankAccounts: BankAccount[];
  bankTransactions: BankTransaction[];
  cashEntries: CashEntry[];
  documents: DocumentFile[];
  documentRequests: DocumentRequest[];
  tasks: Task[];
  automations: AutomationRule[];
  timeEntries: TimeEntry[];
  taxDeadlines: TaxDeadline[];
  payrollRuns: PayrollRun[];
  absences: Absence[];
  fixedAssets: FixedAsset[];
  grants: Grant[];
  grantApplications: GrantApplication[];
  integrations: IntegrationConnection[];
  activities: Activity[];
  notifications: AppNotification[];
  audit: AuditEntry[];
}
