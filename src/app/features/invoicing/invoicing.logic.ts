import { Cents, Currency, Invoice, InvoiceStatus, IsoDate, JournalLine, TaxRule } from '../../core/data/models';
import { convert, invoiceTotals } from '../../core/data/money';

// Pure invoicing logic: numbering, status, payments and the journal entries invoices generate.

export const DEFAULT_TEMPLATE = '{seq}-{client}/{year}';

export function grossOf(inv: Pick<Invoice, 'lines'>): Cents {
  return invoiceTotals(inv.lines).gross;
}

export function openAmount(inv: Pick<Invoice, 'lines' | 'paidAmount' | 'status'>): Cents {
  return inv.status === 'cancelled' || inv.status === 'draft' ? 0 : grossOf(inv) - inv.paidAmount;
}

/** Status shown to users: issued / partially paid past due date become "overdue". */
export function effectiveStatus(inv: Invoice, todayIso: IsoDate): InvoiceStatus {
  if ((inv.status === 'issued' || inv.status === 'partially_paid') && inv.dueDate < todayIso) {
    return 'overdue';
  }
  return inv.status;
}

export function formatNumber(
  template: string,
  parts: { seq: number; client: string; year: string },
): string {
  return template
    .replace('{seq}', String(parts.seq).padStart(3, '0'))
    .replace('{client}', parts.client)
    .replace('{year}', parts.year);
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Next sales invoice number for a client and year: highest sequence matching the template + 1. */
export function nextInvoiceNumber(
  existing: readonly Pick<Invoice, 'clientId' | 'kind' | 'number'>[],
  clientId: string,
  clientCode: string,
  year: string,
  template: string = DEFAULT_TEMPLATE,
): string {
  const pattern = new RegExp(
    '^' +
      esc(template)
        .replace(esc('{seq}'), '(\\d+)')
        .replace(esc('{client}'), esc(clientCode))
        .replace(esc('{year}'), year) +
      '$',
  );
  let max = 0;
  for (const i of existing) {
    if (i.clientId !== clientId || i.kind !== 'sales') continue;
    const m = pattern.exec(i.number);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return formatNumber(template, { seq: max + 1, client: clientCode, year });
}

export function validTemplate(t: string): boolean {
  return t.includes('{seq}') && t.length <= 40;
}

/** Tax rules valid on a date. */
export function rulesOn(rules: readonly TaxRule[], date: IsoDate): TaxRule[] {
  return rules.filter((r) => r.validFrom <= date && (!r.validTo || date <= r.validTo));
}

/** Payment application: new paid amount and status (never above gross). */
export function applyPayment(
  inv: Pick<Invoice, 'lines' | 'paidAmount'>,
  amount: Cents,
): { paidAmount: Cents; status: 'partially_paid' | 'paid' } {
  const gross = grossOf(inv);
  const paidAmount = Math.min(gross, inv.paidAmount + amount);
  return { paidAmount, status: paidAmount >= gross ? 'paid' : 'partially_paid' };
}

/** Totals in BAM for ledger postings (EUR invoices are converted at the fixed peg). */
export function bamTotals(inv: Pick<Invoice, 'lines' | 'currency'>) {
  const t = invoiceTotals(inv.lines);
  const net = convert(t.net, inv.currency as Currency, 'BAM');
  const gross = convert(t.gross, inv.currency as Currency, 'BAM');
  return { net, vat: gross - net, gross };
}

export function salesJournalLines(
  inv: Pick<Invoice, 'lines' | 'currency'>,
  partnerName: string,
  revenueAccount: string,
): JournalLine[] {
  const t = bamTotals(inv);
  return [
    { accountCode: '2010', debit: t.gross, credit: 0, description: partnerName },
    { accountCode: revenueAccount, debit: 0, credit: t.net, description: inv.lines[0]?.description ?? '' },
    ...(t.vat ? [{ accountCode: '4700', debit: 0, credit: t.vat, description: 'PDV' }] : []),
  ];
}

export function purchaseJournalLines(
  inv: Pick<Invoice, 'lines' | 'currency'>,
  partnerName: string,
  expenseAccount: string,
): JournalLine[] {
  const t = bamTotals(inv);
  return [
    { accountCode: expenseAccount, debit: t.net, credit: 0, description: inv.lines[0]?.description ?? '' },
    ...(t.vat ? [{ accountCode: '2700', debit: t.vat, credit: 0, description: 'Ulazni PDV' }] : []),
    { accountCode: '4320', debit: 0, credit: t.gross, description: partnerName },
  ];
}

/** Payment journal lines in BAM: sales D bank|cash / C 2010; purchase D 4320 / C bank|cash. */
export function paymentJournalLines(
  kind: Invoice['kind'],
  amountBam: Cents,
  cashAccount: string,
  partnerName: string,
  number: string,
): JournalLine[] {
  return kind === 'sales'
    ? [
        { accountCode: cashAccount, debit: amountBam, credit: 0, description: partnerName },
        { accountCode: '2010', debit: 0, credit: amountBam, description: number },
      ]
    : [
        { accountCode: '4320', debit: amountBam, credit: 0, description: number },
        { accountCode: cashAccount, debit: 0, credit: amountBam, description: partnerName },
      ];
}

/** Business partner turnover / open balance (BAM equivalents), cancelled and draft invoices ignored. */
export function partnerStats(invoices: readonly Invoice[], partnerId: string) {
  let turnover = 0;
  let open = 0;
  let count = 0;
  for (const i of invoices) {
    if (i.partnerId !== partnerId || i.status === 'cancelled' || i.status === 'draft') continue;
    count++;
    turnover += convert(grossOf(i), i.currency, 'BAM');
    open += convert(openAmount(i), i.currency, 'BAM');
  }
  return { turnover, open, count };
}
