import { daysBetween, lastMonths } from '../../core/data/dates';
import { Cents, AccountingService, Client, DocumentFile, Employee, Invoice, Task, TimeEntry } from '../../core/data/models';
import { sum } from '../../core/data/money';
import { openAmount } from '../invoicing/invoicing.logic';

// Pure aggregations behind the report center. Everything is derived from the dataset.

export function monthRange(from: string, to: string): string[] {
  if (from > to) return [];
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  while ((y < ty || (y === ty && m <= tm)) && out.length < 120) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
export { lastMonths };

/** Months a client is billed within the range (not before its creation month). */
export function billedMonths(c: Pick<Client, 'createdAt' | 'status'>, months: readonly string[]): number {
  if (c.status === 'archived') return 0;
  return months.filter((m) => m >= c.createdAt.slice(0, 7)).length;
}

export interface ProfitRow {
  clientId: string;
  fee: Cents;
  hours: number;
  cost: Cents;
  margin: Cents;
  marginPct: number;
}

export function profitability(
  clients: readonly Client[],
  entries: readonly TimeEntry[],
  employees: readonly Pick<Employee, 'id' | 'hourlyRate'>[],
  months: readonly string[],
): ProfitRow[] {
  const rate = new Map(employees.map((e) => [e.id, e.hourlyRate]));
  const set = new Set(months);
  return clients.map((c) => {
    const mine = entries.filter((t) => t.clientId === c.id && set.has(t.date.slice(0, 7)));
    const hours = mine.reduce((s, t) => s + t.hours, 0);
    const cost = mine.reduce((s, t) => s + Math.round(t.hours * (rate.get(t.employeeId) ?? 0)), 0);
    const fee = c.monthlyFee * billedMonths(c, months);
    const margin = fee - cost;
    return { clientId: c.id, fee, hours, cost, margin, marginPct: fee ? Math.round((margin / fee) * 1000) / 10 : 0 };
  });
}

/** Fee revenue split equally across the services a client buys. */
export function serviceRevenue(clients: readonly Client[], months: readonly string[]): Record<AccountingService, Cents> {
  const out: Record<AccountingService, Cents> = { bookkeeping: 0, payroll: 0, vat: 0, annual_statements: 0, consulting: 0, grants: 0 };
  for (const c of clients) {
    if (!c.services.length) continue;
    const fee = c.monthlyFee * billedMonths(c, months);
    const share = Math.floor(fee / c.services.length);
    c.services.forEach((s, i) => (out[s] += share + (i === 0 ? fee - share * c.services.length : 0)));
  }
  return out;
}

export type AgingBucket = '0-30' | '31-60' | '61-90' | '90+';
export const AGING_BUCKETS: AgingBucket[] = ['0-30', '31-60', '61-90', '90+'];

export function agingBucket(daysPastDue: number): AgingBucket {
  return daysPastDue <= 30 ? '0-30' : daysPastDue <= 60 ? '31-60' : daysPastDue <= 90 ? '61-90' : '90+';
}

export interface AgingRow {
  invoice: Invoice;
  open: Cents;
  daysPastDue: number;
  bucket: AgingBucket;
}

/** Open sales invoices with days past due (not-yet-due invoices count as 0 days and sit in 0-30). */
export function aging(invoices: readonly Invoice[], now: string): { rows: AgingRow[]; totals: Record<AgingBucket, Cents> } {
  const rows = invoices
    .filter((i) => i.kind === 'sales' && (i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue'))
    .map((invoice) => {
      const daysPastDue = Math.max(0, daysBetween(invoice.dueDate, now));
      return { invoice, open: openAmount(invoice), daysPastDue, bucket: agingBucket(daysPastDue) };
    })
    .filter((r) => r.open > 0)
    .sort((a, b) => b.daysPastDue - a.daysPastDue || b.open - a.open);
  const totals: Record<AgingBucket, Cents> = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  for (const r of rows) totals[r.bucket] += r.open;
  return { rows, totals };
}

export function cumulativeClients(clients: readonly Pick<Client, 'createdAt'>[], months: readonly string[]): number[] {
  return months.map((m) => clients.filter((c) => c.createdAt.slice(0, 7) <= m).length);
}

export interface Productivity {
  employeeId: string;
  hours: number;
  clients: number;
  tasksDone: number;
}

export function productivity(
  employees: readonly Pick<Employee, 'id'>[],
  entries: readonly TimeEntry[],
  tasks: readonly Pick<Task, 'assigneeId' | 'status'>[],
  months: readonly string[],
): Productivity[] {
  const set = new Set(months);
  return employees.map((e) => {
    const mine = entries.filter((t) => t.employeeId === e.id && set.has(t.date.slice(0, 7)));
    return {
      employeeId: e.id,
      hours: sum(mine.map((t) => t.hours)),
      clients: new Set(mine.map((t) => t.clientId)).size,
      tasksDone: tasks.filter((t) => t.assigneeId === e.id && t.status === 'done').length,
    };
  });
}

export const DOC_STATUSES: DocumentFile['status'][] = ['uploaded', 'processing', 'review', 'approved', 'archived'];

export function docsByMonth(docs: readonly DocumentFile[], months: readonly string[]): { month: string; counts: Record<DocumentFile['status'], number> }[] {
  return months.map((month) => {
    const counts = { uploaded: 0, processing: 0, review: 0, approved: 0, archived: 0 };
    for (const d of docs) if (d.uploadedAt.slice(0, 7) === month) counts[d.status]++;
    return { month, counts };
  });
}

