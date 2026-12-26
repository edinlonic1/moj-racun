import { addDays } from '../../core/data/dates';
import { BankAccount, BankTransaction, Cents, CashEntry, Invoice, IsoDate } from '../../core/data/models';
import { convert } from '../../core/data/money';
import { openAmount } from '../invoicing/invoicing.logic';

export type Confidence = 'high' | 'medium' | 'low';

export interface Suggestion {
  invoice: Invoice;
  confidence: Confidence;
  /** Amount of the open invoice expressed in the bank account's currency. */
  openInAccountCurrency: Cents;
}

const isOpen = (i: Invoice) => i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue';

/**
 * Candidate invoices for an unmatched transaction (inflow -> sales, outflow -> purchases, same client).
 * high   = amount equals open amount and the reference/description contains the invoice number
 * medium = amount equals open amount
 * low    = reference contains the invoice number but the amount differs (partial payment, never above the open amount)
 */
export function suggestMatches(
  tx: Pick<BankTransaction, 'amount' | 'reference' | 'description' | 'clientId'>,
  account: Pick<BankAccount, 'currency'>,
  invoices: readonly Invoice[],
): Suggestion[] {
  const kind: Invoice['kind'] = tx.amount >= 0 ? 'sales' : 'purchase';
  const amount = Math.abs(tx.amount);
  const text = `${tx.reference} ${tx.description}`.toLowerCase();
  const out: Suggestion[] = [];
  for (const invoice of invoices) {
    if (invoice.clientId !== tx.clientId || invoice.kind !== kind || !isOpen(invoice)) continue;
    const open = convert(openAmount(invoice), invoice.currency, account.currency);
    const refHit = text.includes(invoice.number.toLowerCase());
    const equal = Math.abs(open - amount) <= 1;
    const confidence: Confidence | null = equal ? (refHit ? 'high' : 'medium') : refHit && amount < open ? 'low' : null;
    if (confidence) out.push({ invoice, confidence, openInAccountCurrency: open });
  }
  const rank: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => rank[a.confidence] - rank[b.confidence]);
}

/** Can this transaction be applied to this invoice (right direction, not exceeding the open amount)? */
export function canApply(tx: Pick<BankTransaction, 'amount' | 'clientId'>, account: Pick<BankAccount, 'currency'>, inv: Invoice): boolean {
  if (inv.clientId !== tx.clientId || !isOpen(inv)) return false;
  if ((tx.amount >= 0) !== (inv.kind === 'sales')) return false;
  return Math.abs(tx.amount) <= convert(openAmount(inv), inv.currency, account.currency) + 1;
}

export function accountBalance(account: Pick<BankAccount, 'id' | 'openingBalance'>, txs: readonly BankTransaction[], upTo?: IsoDate): Cents {
  return (
    account.openingBalance +
    txs.filter((t) => t.bankAccountId === account.id && (!upTo || t.date <= upTo)).reduce((s, t) => s + t.amount, 0)
  );
}

/** Statement vs books: what the unbooked (unmatched + ignored) lines explain, and what is still unexplained. */
export function reconciliationSummary(statementBalance: Cents, bookBalance: Cents, txs: readonly BankTransaction[]) {
  const unbooked = txs.filter((t) => t.status !== 'matched').reduce((s, t) => s + t.amount, 0);
  const difference = statementBalance - bookBalance;
  return { difference, unbooked, unexplained: difference - unbooked };
}

/** SVG polyline points for a mini balance chart. */
export function sparkPoints(values: readonly number[], w: number, h: number, pad = 2): string {
  if (values.length < 2) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values
    .map((v, i) => `${((i / (values.length - 1)) * (w - 2 * pad) + pad).toFixed(1)},${(h - pad - ((v - min) / span) * (h - 2 * pad)).toFixed(1)}`)
    .join(' ');
}

/** Balance at weekly points over the last `weeks` weeks (oldest first), ending today. */
export function weeklyBalances(account: Pick<BankAccount, 'id' | 'openingBalance'>, txs: readonly BankTransaction[], today: IsoDate, weeks = 12): Cents[] {
  return Array.from({ length: weeks + 1 }, (_, i) => accountBalance(account, txs, addDays(today, -7 * (weeks - i))));
}

export function cashBalance(entries: readonly Pick<CashEntry, 'amount'>[]): Cents {
  return entries.reduce((s, e) => s + e.amount, 0);
}

export function nextCashNumber(entries: readonly Pick<CashEntry, 'number'>[]): string {
  const prefix = 'BL-';
  let max = 0;
  for (const e of entries) max = Math.max(max, Number(e.number.slice(prefix.length)) || 0);
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}
