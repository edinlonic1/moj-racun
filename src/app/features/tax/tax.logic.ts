import { addMonths, today } from '../../core/data/dates';
import { Cents, Client, Invoice, JournalEntry, Partner, TaxDeadline } from '../../core/data/models';
import { convert, lineTotals } from '../../core/data/money';
import { turnover } from '../../core/data/ledger';

// Pure VAT / deadline logic for the demo PDV screen. ILLUSTRATIVE: not a validated tax calculation.

export interface VatRow {
  invoiceId: string;
  number: string;
  partner: string;
  partnerJib: string;
  date: string;
  base: Cents;
  vat: Cents;
  byRate: Record<number, { base: Cents; vat: Cents }>;
  /** Linked journal entry is missing, a draft, or dated after the VAT period. */
  booking: 'ok' | 'missing' | 'draft' | 'late';
}

export interface VatPeriod {
  output: VatRow[];
  input: VatRow[];
  outputBase: Cents;
  outputVat: Cents;
  inputBase: Cents;
  inputVat: Cents;
  /** output − input; positive = payable, negative = refundable */
  balance: Cents;
  outputByRate: Record<number, { base: Cents; vat: Cents }>;
  ledgerOutput: Cents;
  ledgerInput: Cents;
}

export type WarningCode =
  | 'notInVat'
  | 'missingJib'
  | 'lateBooked'
  | 'draftEntries'
  | 'unbooked'
  | 'ledgerMismatch';
export interface VatWarning {
  code: WarningCode;
  count: number;
  /** blocking = the declaration should not be submitted before this is resolved */
  blocking: boolean;
}

export function lastDayOf(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** Default VAT period = previous calendar month. */
export function defaultVatPeriod(now = today()): string {
  return addMonths(now.slice(0, 7) + '-01', -1).slice(0, 7);
}

function rowFor(inv: Invoice, partner: Partner | undefined, entries: readonly JournalEntry[], period: string): VatRow {
  const byRate: VatRow['byRate'] = {};
  let base = 0;
  let vat = 0;
  for (const l of inv.lines) {
    const t = lineTotals(l);
    const b = convert(t.net, inv.currency, 'BAM');
    const v = convert(t.vat, inv.currency, 'BAM');
    const cur = byRate[l.vatRate] ?? { base: 0, vat: 0 };
    byRate[l.vatRate] = { base: cur.base + b, vat: cur.vat + v };
    base += b;
    vat += v;
  }
  const je =
    entries.find((e) => e.id === inv.journalEntryId) ??
    entries.find((e) => e.source.type === 'invoice' && e.source.id === inv.id);
  const booking: VatRow['booking'] = !je
    ? 'missing'
    : je.status === 'draft'
      ? 'draft'
      : je.date.slice(0, 7) > period
        ? 'late'
        : 'ok';
  return {
    invoiceId: inv.id,
    number: inv.number,
    partner: partner?.name ?? '—',
    partnerJib: partner?.jib ?? '',
    date: inv.issueDate,
    base,
    vat,
    byRate,
    booking,
  };
}

export function vatPeriod(
  clientId: string,
  period: string,
  invoices: readonly Invoice[],
  partners: readonly Partner[],
  entries: readonly JournalEntry[],
): VatPeriod {
  const ours = entries.filter((e) => e.clientId === clientId);
  const inPeriod = invoices.filter(
    (i) =>
      i.clientId === clientId &&
      i.issueDate.slice(0, 7) === period &&
      i.status !== 'draft' &&
      i.status !== 'cancelled',
  );
  const rows = (kind: Invoice['kind']) =>
    inPeriod
      .filter((i) => i.kind === kind)
      .map((i) =>
        rowFor(i, partners.find((p) => p.id === i.partnerId), ours, period),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  const output = rows('sales');
  const input = rows('purchase');
  const sumOf = (r: VatRow[], k: 'base' | 'vat') => r.reduce((s, x) => s + x[k], 0);
  const outputByRate: VatPeriod['outputByRate'] = {};
  for (const r of output)
    for (const [rate, v] of Object.entries(r.byRate)) {
      const cur = outputByRate[Number(rate)] ?? { base: 0, vat: 0 };
      outputByRate[Number(rate)] = { base: cur.base + v.base, vat: cur.vat + v.vat };
    }
  const t = turnover(ours, `${period}-01`, lastDayOf(period));
  const o = t.get('4700');
  const i = t.get('2700');
  return {
    output,
    input,
    outputBase: sumOf(output, 'base'),
    outputVat: sumOf(output, 'vat'),
    inputBase: sumOf(input, 'base'),
    inputVat: sumOf(input, 'vat'),
    balance: sumOf(output, 'vat') - sumOf(input, 'vat'),
    outputByRate,
    ledgerOutput: o ? o.credit - o.debit : 0,
    ledgerInput: i ? i.debit - i.credit : 0,
  };
}

export function vatWarnings(
  client: Pick<Client, 'vatNumber'>,
  p: VatPeriod,
  entries: readonly JournalEntry[],
  clientId: string,
  period: string,
): VatWarning[] {
  const w: VatWarning[] = [];
  const all = [...p.output, ...p.input];
  if (!client.vatNumber) w.push({ code: 'notInVat', count: 1, blocking: true });
  const noJib = p.input.filter((r) => r.partnerJib.replace(/\D/g, '').length !== 13).length;
  if (noJib) w.push({ code: 'missingJib', count: noJib, blocking: false });
  const late = all.filter((r) => r.booking === 'late').length;
  if (late) w.push({ code: 'lateBooked', count: late, blocking: false });
  const unbooked = all.filter((r) => r.booking === 'missing').length;
  if (unbooked) w.push({ code: 'unbooked', count: unbooked, blocking: true });
  const drafts = entries.filter(
    (e) => e.clientId === clientId && e.status === 'draft' && e.date.slice(0, 7) === period,
  ).length;
  if (drafts) w.push({ code: 'draftEntries', count: drafts, blocking: true });
  if (p.ledgerOutput !== p.outputVat || p.ledgerInput !== p.inputVat)
    w.push({ code: 'ledgerMismatch', count: 1, blocking: false });
  return w;
}

/** Status shown for a deadline: anything unsubmitted and past due is "overdue". */
export function deadlineStatus(d: Pick<TaxDeadline, 'status' | 'dueDate'>, now = today()): TaxDeadline['status'] | 'overdue' {
  return d.status !== 'submitted' && d.dueDate < now ? 'overdue' : d.status;
}

/** Statutory-style due date for a monthly return: 10th of the following month (demo). */
export function vatDueDate(period: string): string {
  return addMonths(period + '-01', 1).slice(0, 8) + '10';
}

/** Demo PDV form lines (field numbers are illustrative, not the official UIO form). */
export function vatFormFields(p: VatPeriod): { no: string; key: string; amount: Cents; strong?: boolean }[] {
  const std = p.outputByRate[17] ?? { base: 0, vat: 0 };
  const other = p.outputBase - std.base;
  return [
    { no: '11', key: 'f11', amount: p.outputBase },
    { no: '12', key: 'f12', amount: std.base },
    { no: '13', key: 'f13', amount: other },
    { no: '21', key: 'f21', amount: p.outputVat, strong: true },
    { no: '31', key: 'f31', amount: p.inputBase },
    { no: '41', key: 'f41', amount: p.inputVat, strong: true },
    { no: '51', key: 'f51', amount: Math.max(0, p.balance), strong: true },
    { no: '52', key: 'f52', amount: Math.max(0, -p.balance), strong: true },
  ];
}

export function vatXml(client: Pick<Client, 'name' | 'jib' | 'vatNumber'>, period: string, p: VatPeriod): string {
  const f = vatFormFields(p)
    .map((x) => `    <Field no="${x.no}">${(x.amount / 100).toFixed(2)}</Field>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- DEMO export - not a valid UIO e-submission -->\n<PdvPrijava period="${period}">\n  <Obveznik jib="${client.jib}" pdv="${client.vatNumber ?? ''}">${client.name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</Obveznik>\n  <Polja>\n${f}\n  </Polja>\n</PdvPrijava>\n`;
}
