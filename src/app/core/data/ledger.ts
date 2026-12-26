import { Account, Cents, JournalEntry } from './models';

// Pure ledger aggregations shared by Accounting, Dashboard, Clients and Reports.
// Only POSTED entries (including reversals, which are posted entries themselves) count toward balances.

export interface AccountTotals {
  code: string;
  debit: Cents;
  credit: Cents;
}

export function posted(entries: readonly JournalEntry[]): JournalEntry[] {
  return entries.filter((e) => e.status !== 'draft');
}

/** Debit/credit turnover per account code for entries within [from, to] (inclusive, ISO dates; omit for all). */
export function turnover(
  entries: readonly JournalEntry[],
  from?: string,
  to?: string,
): Map<string, AccountTotals> {
  const map = new Map<string, AccountTotals>();
  for (const e of posted(entries)) {
    if ((from && e.date < from) || (to && e.date > to)) continue;
    for (const l of e.lines) {
      const t = map.get(l.accountCode) ?? { code: l.accountCode, debit: 0, credit: 0 };
      t.debit += l.debit;
      t.credit += l.credit;
      map.set(l.accountCode, t);
    }
  }
  return map;
}

/** Signed balance in the account's natural direction (positive = normal balance). */
export function naturalBalance(t: AccountTotals, account: Pick<Account, 'nature'>): Cents {
  return account.nature === 'debit' ? t.debit - t.credit : t.credit - t.debit;
}

/** Sum of natural balances for accounts whose code starts with a prefix (class / group). */
export function balanceByPrefix(
  totals: Map<string, AccountTotals>,
  prefix: string,
  nature: 'debit' | 'credit',
): Cents {
  let sum = 0;
  for (const t of totals.values()) {
    if (t.code.startsWith(prefix))
      sum += nature === 'debit' ? t.debit - t.credit : t.credit - t.debit;
  }
  return sum;
}

export interface ProfitAndLoss {
  revenue: Cents;
  expenses: Cents;
  profit: Cents;
}

/** Revenue (class 6) and expenses (class 5) for a period. */
export function profitAndLoss(
  entries: readonly JournalEntry[],
  from?: string,
  to?: string,
): ProfitAndLoss {
  const t = turnover(entries, from, to);
  const revenue = balanceByPrefix(t, '6', 'credit');
  const expenses = balanceByPrefix(t, '5', 'debit');
  return { revenue, expenses, profit: revenue - expenses };
}

/** P&L per month ('YYYY-MM') for the given months. */
export function monthlyPnl(
  entries: readonly JournalEntry[],
  months: readonly string[],
): (ProfitAndLoss & { month: string })[] {
  return months.map((m) => ({ month: m, ...profitAndLoss(entries, `${m}-01`, `${m}-31`) }));
}

export function isBalanced(entry: Pick<JournalEntry, 'lines'>): boolean {
  const d = entry.lines.reduce((s, l) => s + l.debit, 0);
  const c = entry.lines.reduce((s, l) => s + l.credit, 0);
  return d === c && d > 0;
}

/** NK-YYYY-#### : next free sequence per client and year. */
export function nextEntryNumber(
  entries: readonly Pick<JournalEntry, 'clientId' | 'number'>[],
  clientId: string,
  year: string,
): string {
  const prefix = `NK-${year}-`;
  let max = 0;
  for (const e of entries) {
    if (e.clientId === clientId && e.number.startsWith(prefix)) {
      max = Math.max(max, Number(e.number.slice(prefix.length)) || 0);
    }
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}
