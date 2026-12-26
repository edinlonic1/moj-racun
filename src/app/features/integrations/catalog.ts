// Connector catalog for the Integration Hub. Brand names are shown as colored monogram tiles (no real logos).
// All connectors are SIMULATED in the demo; `docsUrl` values are placeholders.

export type ConnectorCategory =
  | 'accounting'
  | 'banking'
  | 'tax'
  | 'storage'
  | 'communication'
  | 'ai'
  | 'esign'
  | 'other';

export const CATEGORIES: ConnectorCategory[] = [
  'accounting',
  'banking',
  'tax',
  'storage',
  'communication',
  'ai',
  'esign',
  'other',
];

export type DataType =
  | 'invoices'
  | 'journal'
  | 'partners'
  | 'transactions'
  | 'statements'
  | 'vat'
  | 'filings'
  | 'documents'
  | 'emails'
  | 'backup'
  | 'messages'
  | 'ocr'
  | 'signatures'
  | 'payments'
  | 'export'
  | 'events';

/** Default target inside MojRačun for each synchronised data type (editable in the mapping editor). */
export const DEFAULT_TARGETS: Record<DataType, string> = {
  invoices: 'invoicing.invoices',
  journal: 'accounting.journal',
  partners: 'invoicing.partners',
  transactions: 'banking.transactions',
  statements: 'banking.statements',
  vat: 'tax.vat',
  filings: 'tax.reports',
  documents: 'documents.inbox',
  emails: 'documents.inbox',
  backup: 'documents.archive',
  messages: 'clients.messages',
  ocr: 'documents.ocr',
  signatures: 'documents.signed',
  payments: 'invoicing.payments',
  export: 'reports.exports',
  events: 'automation.triggers',
};

export interface ConfigField {
  key: string;
  type: 'text' | 'password' | 'select' | 'toggle';
  required: boolean;
  /** Secrets are never persisted – they live in component memory during connect/test and are discarded. */
  secret: boolean;
  options?: string[];
  placeholder?: string;
}

export interface ConnectorDef {
  id: string;
  name: string;
  category: ConnectorCategory;
  /** lucide icon (kebab-case) used on the detail page header. */
  icon: string;
  /** Monogram tile color (brand-neutral). */
  color: string;
  fields: ConfigField[];
  dataTypes: DataType[];
  docsUrl: string;
}

const text = (key: string, required = true, placeholder?: string): ConfigField => ({
  key, type: 'text', required, secret: false, placeholder,
});
const secret = (key: string, required = true): ConfigField => ({
  key, type: 'password', required, secret: true,
});
const select = (key: string, options: string[]): ConfigField => ({
  key, type: 'select', required: true, secret: false, options,
});
const toggle = (key: string): ConfigField => ({
  key, type: 'toggle', required: false, secret: false,
});

const accountingFields = [text('endpoint', true, 'https://…'), text('company'), text('username'), secret('apiKey')];
const bankFields = [
  text('accounts', true, '2'),
  select('environment', ['sandbox', 'production']),
  text('clientId'),
  secret('clientSecret'),
];
const taxFields = [text('jib', true, '4200000000000'), text('username'), secret('password')];
const oauthFields = (extra: ConfigField[] = []) => [text('account', true, 'ured@biro-una.demo'), ...extra, secret('accessToken')];
const aiFields = (models: string[]) => [select('model', models), secret('apiKey'), toggle('redactPii')];

const D = 'https://example.org/demo/docs/';
const def = (
  id: string, name: string, category: ConnectorCategory, icon: string, color: string,
  fields: ConfigField[], dataTypes: DataType[],
): ConnectorDef => ({ id, name, category, icon, color, fields, dataTypes, docsUrl: D + id });

export const CATALOG: ConnectorDef[] = [
  // Accounting software
  def('pantheon', 'Pantheon', 'accounting', 'calculator', '#0e7490', accountingFields, ['journal', 'partners', 'invoices']),
  def('synesis', 'Synesis', 'accounting', 'calculator', '#7c3aed', accountingFields, ['journal', 'partners', 'invoices']),
  def('e_racuni', 'e-Računi', 'accounting', 'receipt', '#b45309', accountingFields, ['invoices', 'partners', 'payments']),
  def('minimax', 'Minimax', 'accounting', 'calculator', '#be185d', accountingFields, ['invoices', 'journal', 'partners']),
  def('other_local', 'Drugi lokalni ERP', 'accounting', 'database', '#475569', accountingFields, ['journal', 'invoices']),
  // Banking
  def('unicredit', 'UniCredit Bank', 'banking', 'landmark', '#b91c1c', bankFields, ['transactions', 'statements']),
  def('raiffeisen', 'Raiffeisen Bank', 'banking', 'landmark', '#a16207', bankFields, ['transactions', 'statements']),
  def('nlb', 'NLB Banka', 'banking', 'landmark', '#1d4ed8', bankFields, ['transactions', 'statements']),
  def('procredit', 'ProCredit Bank', 'banking', 'landmark', '#15803d', bankFields, ['transactions', 'statements']),
  def('sparkasse', 'Sparkasse Bank', 'banking', 'landmark', '#c2410c', bankFields, ['transactions', 'statements']),
  def('psd2_generic', 'PSD2 / Open Banking', 'banking', 'plug-zap', '#0369a1', bankFields, ['transactions', 'statements', 'payments']),
  // Tax & government
  def('uino', 'UIO BiH', 'tax', 'shield-check', '#1e3a8a', taxFields, ['vat', 'filings']),
  def('pufbih', 'Porezna uprava FBiH', 'tax', 'landmark', '#0f766e', taxFields, ['filings']),
  def('purs', 'Porezna uprava RS', 'tax', 'landmark', '#9f1239', taxFields, ['filings']),
  def('efaktura', 'e-Faktura / fiskalizacija', 'tax', 'file-check-2', '#4d7c0f', [...taxFields, select('environment', ['sandbox', 'production'])], ['invoices', 'filings']),
  // Documents & storage
  def('google_drive', 'Google Drive', 'storage', 'cloud', '#2563eb', oauthFields([text('folder', true, '/Arhiva klijenata')]), ['backup', 'documents']),
  def('onedrive', 'OneDrive', 'storage', 'cloud', '#0284c7', oauthFields([text('folder', true, '/Klijenti')]), ['backup', 'documents']),
  def('dropbox', 'Dropbox', 'storage', 'cloud', '#1d4ed8', oauthFields([text('folder', true, '/Klijenti')]), ['backup', 'documents']),
  def('sharepoint', 'SharePoint', 'storage', 'layers', '#0f766e', oauthFields([text('site', true, 'https://…')]), ['documents', 'backup']),
  // Communication
  def('gmail', 'Gmail', 'communication', 'mail', '#dc2626', oauthFields([text('label', false, 'Fakture')]), ['emails', 'documents']),
  def('outlook', 'Outlook / Microsoft 365', 'communication', 'mail', '#1d4ed8', oauthFields([text('label', false, 'Fakture')]), ['emails', 'documents']),
  def('smtp', 'SMTP', 'communication', 'send', '#475569', [text('host'), text('port', true, '587'), text('username'), secret('password'), select('encryption', ['starttls', 'ssl', 'none'])], ['messages']),
  def('sms', 'SMS gateway', 'communication', 'smartphone', '#0d9488', [text('senderId', true, 'MojRacun'), secret('apiKey')], ['messages']),
  def('whatsapp', 'WhatsApp Business', 'communication', 'message-square', '#15803d', [text('phoneNumber', true, '+387 61 000 000'), secret('accessToken')], ['messages']),
  def('viber', 'Viber Business', 'communication', 'messages-square', '#7e22ce', [text('botName'), secret('accessToken')], ['messages']),
  // AI & OCR
  def('openai', 'OpenAI', 'ai', 'sparkles', '#0f172a', aiFields(['gpt-4.1', 'gpt-4.1-mini']), ['ocr', 'documents']),
  def('claude', 'Claude (Anthropic)', 'ai', 'bot', '#c2410c', aiFields(['claude-sonnet', 'claude-haiku']), ['ocr', 'documents']),
  def('gemini', 'Gemini', 'ai', 'sparkles', '#4338ca', aiFields(['gemini-pro', 'gemini-flash']), ['ocr', 'documents']),
  def('azure_di', 'Azure Document Intelligence', 'ai', 'scan-text', '#0369a1', [select('region', ['westeurope', 'northeurope']), select('model', ['prebuilt-invoice', 'prebuilt-receipt']), secret('apiKey')], ['ocr']),
  def('ocr_generic', 'Generički OCR (REST)', 'ai', 'scan-text', '#475569', [text('endpoint', true, 'https://…'), secret('apiKey')], ['ocr']),
  // E-signature
  def('docusign', 'DocuSign', 'esign', 'signature', '#b45309', [text('accountId'), select('environment', ['sandbox', 'production']), secret('apiKey')], ['signatures']),
  def('adobe_sign', 'Adobe Acrobat Sign', 'esign', 'signature', '#b91c1c', [text('accountId'), secret('apiKey')], ['signatures']),
  def('qes_provider', 'Kvalifikovani potpis (QES)', 'esign', 'key-round', '#0f766e', [text('providerUrl', true, 'https://…'), text('certificateId'), secret('pin')], ['signatures']),
  // Other
  def('stripe', 'Stripe', 'other', 'credit-card', '#6d28d9', [select('environment', ['sandbox', 'production']), secret('apiKey'), secret('webhookSecret', false)], ['payments']),
  def('paddle', 'Paddle', 'other', 'credit-card', '#0369a1', [select('environment', ['sandbox', 'production']), secret('apiKey')], ['payments']),
  def('export_formats', 'Izvoz podataka (CSV / XLSX / XML)', 'other', 'file-spreadsheet', '#15803d', [select('format', ['csv', 'xlsx', 'xml']), toggle('includeAttachments')], ['export']),
  def('rest_api', 'REST API', 'other', 'globe', '#334155', [text('baseUrl', true, 'https://…'), secret('apiKey')], ['events']),
  def('webhooks', 'Webhooks', 'other', 'webhook', '#be123c', [text('webhookUrl', true, 'https://…'), secret('signingSecret')], ['events']),
];

export const BY_ID = new Map(CATALOG.map((c) => [c.id, c]));

export function monogram(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
}
