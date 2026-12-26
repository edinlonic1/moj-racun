import { AccountTotals, posted, turnover } from '../../core/data/ledger';
import { addDays } from '../../core/data/dates';
import { Account, Cents, IsoDate, JournalEntry, JournalLine } from '../../core/data/models';

// Pure accounting logic: posting validation, numbering, reversal, ledger, trial balance and statements.
// All amounts are integer cents. Only posted (and reversed) entries count toward balances.

export const CASH_CODES = ['2410', '2430'];

export type EntryError =
  | 'minLines'
  | 'noAccount'
  | 'unknownAccount'
  | 'notPostable'
  | 'bothSides'
  | 'noAmount'
  | 'unbalanced';

export function lineTotals(lines: readonly Pick<JournalLine, 'debit' | 'credit'>[]) {
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  return { debit, credit, difference: debit - credit };
}

/** Blank rows (no account and no amount) are ignored by the editor; everything else is validated. */
export function isBlankLine(l: JournalLine): boolean {
  return !l.accountCode && !l.debit && !l.credit;
}

export function validateEntry(
  rawLines: readonly JournalLine[],
  accounts: readonly Pick<Account, 'code' | 'postable' | 'active'>[],
): EntryError[] {
  const lines = rawLines.filter((l) => !isBlankLine(l));
  const errors = new Set<EntryError>();
  if (lines.length < 2) errors.add('minLines');
  for (const l of lines) {
    if (!l.accountCode) errors.add('noAccount');
    else {
      const a = accounts.find((x) => x.code === l.accountCode);
      if (!a) errors.add('unknownAccount');
      else if (!a.postable || !a.active) errors.add('notPostable');
    }
    if (l.debit > 0 && l.credit > 0) errors.add('bothSides');
    else if (l.debit <= 0 && l.credit <= 0) errors.add('noAmount');
    if (l.debit < 0 || l.credit < 0) errors.add('noAmount');
  }
  const t = lineTotals(lines);
  if (t.difference !== 0 || t.debit === 0) errors.add('unbalanced');
  return [...errors];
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

/** Storno: same lines with debit/credit swapped, posted, linked to the original. */
export function buildReversal(
  original: JournalEntry,
  id: string,
  number: string,
  date: IsoDate,
  by: string,
  at: string,
): JournalEntry {
  return {
    id,
    clientId: original.clientId,
    number,
    date,
    description: `Storno ${original.number} – ${original.description}`,
    source: original.source,
    status: 'posted',
    lines: original.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
    reversalOfId: original.id,
    createdBy: by,
    createdAt: at,
    postedAt: at,
  };
}

export function canReverse(e: JournalEntry): boolean {
  return e.status === 'posted' && !e.reversalOfId && !e.reversedById;
}

// ---------- General ledger ----------

export interface LedgerRow {
  entry: JournalEntry;
  line: JournalLine;
  /** Running balance in the account's natural direction. */
  balance: Cents;
}

export function ledgerFor(
  entries: readonly JournalEntry[],
  account: Pick<Account, 'code' | 'nature'>,
  from?: IsoDate,
  to?: IsoDate,
) {
  const sign = account.nature === 'debit' ? 1 : -1;
  const all = posted(entries)
    .filter((e) => e.lines.some((l) => l.accountCode === account.code))
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  let opening = 0;
  let balance = 0;
  let debit = 0;
  let credit = 0;
  const rows: LedgerRow[] = [];
  for (const e of all) {
    for (const l of e.lines) {
      if (l.accountCode !== account.code) continue;
      const delta = sign * (l.debit - l.credit);
      if (from && e.date < from) {
        opening += delta;
        balance += delta;
        continue;
      }
      if (to && e.date > to) continue;
      balance += delta;
      debit += l.debit;
      credit += l.credit;
      rows.push({ entry: e, line: l, balance });
    }
  }
  return { opening, rows, debit, credit, closing: balance };
}

// ---------- Trial balance (bruto bilans) ----------

export interface TrialRow {
  code: string;
  openDebit: Cents;
  openCredit: Cents;
  turnDebit: Cents;
  turnCredit: Cents;
  closeDebit: Cents;
  closeCredit: Cents;
}

const side = (net: Cents): [Cents, Cents] => (net >= 0 ? [net, 0] : [0, -net]);

export function trialBalance(
  entries: readonly JournalEntry[],
  from: IsoDate,
  to: IsoDate,
): TrialRow[] {
  const before = turnover(entries, undefined, addDays(from, -1));
  const during = turnover(entries, from, to);
  const codes = new Set([...before.keys(), ...during.keys()]);
  const zero = (code: string): AccountTotals => ({ code, debit: 0, credit: 0 });
  return [...codes]
    .sort()
    .map((code) => {
      const b = before.get(code) ?? zero(code);
      const d = during.get(code) ?? zero(code);
      const openNet = b.debit - b.credit;
      const [openDebit, openCredit] = side(openNet);
      const [closeDebit, closeCredit] = side(openNet + d.debit - d.credit);
      return {
        code,
        openDebit,
        openCredit,
        turnDebit: d.debit,
        turnCredit: d.credit,
        closeDebit,
        closeCredit,
      };
    })
    .filter((r) => Object.values(r).some((v) => typeof v === 'number' && v !== 0));
}

export function sumTrial(rows: readonly TrialRow[]): Omit<TrialRow, 'code'> {
  const t = {
    openDebit: 0,
    openCredit: 0,
    turnDebit: 0,
    turnCredit: 0,
    closeDebit: 0,
    closeCredit: 0,
  };
  for (const r of rows) {
    t.openDebit += r.openDebit;
    t.openCredit += r.openCredit;
    t.turnDebit += r.turnDebit;
    t.turnCredit += r.turnCredit;
    t.closeDebit += r.closeDebit;
    t.closeCredit += r.closeCredit;
  }
  return t;
}

export function trialBalanced(t: Omit<TrialRow, 'code'>): boolean {
  return (
    t.openDebit === t.openCredit && t.turnDebit === t.turnCredit && t.closeDebit === t.closeCredit
  );
}

// ---------- Financial statements ----------

export interface GroupAmount {
  code: string;
  amount: Cents;
}

/** Sum balances per 2-digit group for the given classes. sign 1 = debit-credit, -1 = credit-debit. */
export function groupAmounts(
  totals: Map<string, AccountTotals>,
  classes: string,
  sign: 1 | -1,
): GroupAmount[] {
  const m = new Map<string, number>();
  for (const t of totals.values()) {
    if (!classes.includes(t.code[0])) continue;
    const g = t.code.slice(0, 2);
    m.set(g, (m.get(g) ?? 0) + sign * (t.debit - t.credit));
  }
  return [...m.entries()]
    .filter(([, v]) => v !== 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, amount]) => ({ code, amount }));
}

export interface BalanceSheet {
  assets: GroupAmount[];
  liabilities: GroupAmount[];
  totalAssets: Cents;
  totalEquityLiabilities: Cents;
  /** Result of years before the year of `asOf` (no year-end closing entries in the demo). */
  priorResult: Cents;
  currentResult: Cents;
}

export function balanceSheet(entries: readonly JournalEntry[], asOf: IsoDate): BalanceSheet {
  const t = turnover(entries, undefined, asOf);
  const yearStart = `${asOf.slice(0, 4)}-01-01`;
  const ytd = turnover(entries, yearStart, asOf);
  const result = (m: Map<string, AccountTotals>) =>
    sum(groupAmounts(m, '6', -1)) - sum(groupAmounts(m, '5', 1));
  const currentResult = result(ytd);
  const priorResult = result(t) - currentResult;
  const assets = groupAmounts(t, '012', 1);
  const liabilities = groupAmounts(t, '34', -1);
  return {
    assets,
    liabilities,
    totalAssets: sum(assets),
    totalEquityLiabilities: sum(liabilities) + priorResult + currentResult,
    priorResult,
    currentResult,
  };
}

export interface IncomeStatement {
  revenue: GroupAmount[];
  expenses: GroupAmount[];
  totalRevenue: Cents;
  totalExpenses: Cents;
  profit: Cents;
}

export function incomeStatement(
  entries: readonly JournalEntry[],
  from: IsoDate,
  to: IsoDate,
): IncomeStatement {
  const t = turnover(entries, from, to);
  const revenue = groupAmounts(t, '6', -1);
  const expenses = groupAmounts(t, '5', 1);
  const totalRevenue = sum(revenue);
  const totalExpenses = sum(expenses);
  return { revenue, expenses, totalRevenue, totalExpenses, profit: totalRevenue - totalExpenses };
}

function sum(rows: readonly GroupAmount[]): Cents {
  return rows.reduce((s, r) => s + r.amount, 0);
}

/** Merge two period series by code for side-by-side comparison. */
export function mergeGroups(
  cur: readonly GroupAmount[],
  prev: readonly GroupAmount[],
): { code: string; cur: Cents; prev: Cents }[] {
  const codes = new Set([...cur.map((x) => x.code), ...prev.map((x) => x.code)]);
  return [...codes].sort().map((code) => ({
    code,
    cur: cur.find((x) => x.code === code)?.amount ?? 0,
    prev: prev.find((x) => x.code === code)?.amount ?? 0,
  }));
}

// ---------- Cash flow (simplified direct method) ----------

export type CashCategory =
  | 'customers'
  | 'otherIncome'
  | 'suppliers'
  | 'payroll'
  | 'taxes'
  | 'otherOperating'
  | 'investing'
  | 'financing';

export const CASH_CATEGORIES: CashCategory[] = [
  'customers',
  'otherIncome',
  'suppliers',
  'payroll',
  'taxes',
  'otherOperating',
  'investing',
  'financing',
];

export function categorizeCash(counterCode: string): CashCategory {
  if (counterCode.startsWith('20')) return 'customers';
  if (counterCode.startsWith('43')) return 'suppliers';
  if (counterCode === '4500') return 'payroll';
  if (/^(4510|4520|47|48)/.test(counterCode)) return 'taxes';
  if (counterCode.startsWith('0')) return 'investing';
  if (counterCode.startsWith('3')) return 'financing';
  if (counterCode.startsWith('6')) return 'otherIncome';
  return 'otherOperating';
}

export interface CashFlow {
  opening: Cents;
  closing: Cents;
  lines: { category: CashCategory; inflow: Cents; outflow: Cents }[];
  net: Cents;
}

export function cashFlow(entries: readonly JournalEntry[], from: IsoDate, to: IsoDate): CashFlow {
  const cashNet = (m: Map<string, AccountTotals>) =>
    CASH_CODES.reduce((s, c) => s + (m.get(c)?.debit ?? 0) - (m.get(c)?.credit ?? 0), 0);
  const opening = cashNet(turnover(entries, undefined, addDays(from, -1)));
  const acc = new Map<CashCategory, { inflow: Cents; outflow: Cents }>(
    CASH_CATEGORIES.map((c) => [c, { inflow: 0, outflow: 0 }]),
  );
  for (const e of posted(entries)) {
    if (e.date < from || e.date > to) continue;
    const delta = e.lines
      .filter((l) => CASH_CODES.includes(l.accountCode))
      .reduce((s, l) => s + l.debit - l.credit, 0);
    if (delta === 0) continue;
    const counter = e.lines
      .filter((l) => !CASH_CODES.includes(l.accountCode))
      .sort((a, b) => b.debit + b.credit - (a.debit + a.credit))[0];
    const cat = categorizeCash(counter?.accountCode ?? '');
    const bucket = acc.get(cat)!;
    if (delta > 0) bucket.inflow += delta;
    else bucket.outflow += -delta;
  }
  const lines = CASH_CATEGORIES.map((category) => ({ category, ...acc.get(category)! }));
  const net = lines.reduce((s, l) => s + l.inflow - l.outflow, 0);
  return { opening, closing: opening + net, lines, net };
}

/** Previous period of equal length directly before [from, to]. */
export function previousPeriod(from: IsoDate, to: IsoDate): { from: IsoDate; to: IsoDate } {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return { from: addDays(from, -days), to: addDays(from, -1) };
}
