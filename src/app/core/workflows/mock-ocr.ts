import { addDays, today } from '../data/dates';
import { DocumentCategory, OcrResult } from '../data/models';
import { splitGross } from '../data/money';

// SIMULATED OCR. Results are derived deterministically from the file name so demos are repeatable.
// Production: an OCR connector (e.g. Azure AI Document Intelligence) behind the same OcrResult contract.

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const suppliers: [name: string, account: string][] = [
  ['Hifa Petrol d.o.o.', '5120'],
  ['Elektroprivreda BiH d.d.', '5120'],
  ['BH Telecom d.d.', '5530'],
  ['Interšped d.o.o.', '5310'],
  ['Grafotisak d.o.o.', '5110'],
  ['Euro-Benz d.o.o.', '5350'],
  ['Domod d.o.o.', '5390'],
];

export function categorize(fileName: string): DocumentCategory {
  const n = fileName.toLowerCase();
  if (/izvod|statement|bank/.test(n)) return 'bank_statement';
  if (/ugovor|contract/.test(n)) return 'contract';
  if (/plat|payroll|mip|gip/.test(n)) return 'payroll';
  if (/pdv|porez|tax/.test(n)) return 'tax';
  if (/rjesenje|rješenje|registr/.test(n)) return 'registration';
  if (/poticaj|grant|prijava/.test(n)) return 'grant_application';
  if (/izlazn|sales/.test(n)) return 'sales_invoice';
  if (/faktur|racun|račun|invoice|uf-|\.jpe?g$|\.png$/.test(n)) return 'purchase_invoice';
  return 'other';
}

export function mockOcr(fileName: string): OcrResult {
  const h = hash(fileName);
  const [supplier, account] = suppliers[h % suppliers.length];
  const gross = 2000 + (h % 250000); // 20,00 – 2.520,00 KM
  const { net, vat } = splitGross(gross, 17);
  const issue = addDays(today(), -(h % 6));
  const confidence = 0.68 + ((h >>> 8) % 31) / 100;
  return {
    supplier,
    supplierJib: '42' + String(h).padStart(11, '0').slice(0, 11),
    invoiceNumber: `${(h % 9000) + 1000}/${issue.slice(0, 4)}`,
    issueDate: issue,
    dueDate: addDays(issue, 15),
    taxBase: net,
    vat,
    total: gross,
    currency: 'BAM',
    suggestedAccountCode: account,
    confidence,
    fieldConfidence: {
      supplier: Math.min(0.99, confidence + 0.08),
      invoiceNumber: Math.min(0.99, confidence + 0.03),
      issueDate: Math.min(0.99, confidence + 0.05),
      total: Math.min(0.99, confidence + 0.06),
      vat: Math.max(0.5, confidence - 0.12),
    },
  };
}
