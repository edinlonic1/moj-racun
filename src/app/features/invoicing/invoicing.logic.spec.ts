import { describe, expect, it } from 'vitest';
import { Invoice } from '../../core/data/models';
import {
  applyPayment,
  effectiveStatus,
  grossOf,
  nextInvoiceNumber,
  paymentJournalLines,
  purchaseJournalLines,
  salesJournalLines,
  validTemplate,
} from './invoicing.logic';

const inv = (over: Partial<Invoice> = {}): Invoice => ({
  id: 'i1',
  clientId: 'c01',
  kind: 'sales',
  number: '001-C01/2026',
  partnerId: 'p1',
  issueDate: '2026-12-01',
  dueDate: '2026-12-15',
  currency: 'BAM',
  lines: [{ description: 'Usluga', quantity: 2, unitPrice: 10000, vatRate: 17, discountPct: 0 }],
  status: 'issued',
  paidAmount: 0,
  note: '',
  ...over,
});

describe('invoicing logic', () => {
  it('computes gross with VAT', () => {
    expect(grossOf(inv())).toBe(23400);
  });
  it('marks past-due unpaid invoices overdue', () => {
    expect(effectiveStatus(inv(), '2026-12-20')).toBe('overdue');
    expect(effectiveStatus(inv(), '2026-12-10')).toBe('issued');
    expect(effectiveStatus(inv({ status: 'paid' }), '2027-01-01')).toBe('paid');
  });
  it('numbers per client and year with template', () => {
    const list = [inv(), inv({ number: '007-C01/2026' }), inv({ clientId: 'c02', number: '050-C02/2026' })];
    expect(nextInvoiceNumber(list, 'c01', 'C01', '2026')).toBe('008-C01/2026');
    expect(nextInvoiceNumber(list, 'c01', 'C01', '2027')).toBe('001-C01/2027');
    expect(nextInvoiceNumber(list, 'c01', 'C01', '2026', 'FA-{year}-{seq}')).toBe('FA-2026-001');
    expect(validTemplate('FA-{year}')).toBe(false);
  });
  it('applies partial then full payment', () => {
    const a = applyPayment(inv(), 10000);
    expect(a).toEqual({ paidAmount: 10000, status: 'partially_paid' });
    expect(applyPayment(inv({ paidAmount: 10000 }), 99999)).toEqual({ paidAmount: 23400, status: 'paid' });
  });
  it('builds balanced journal lines (BAM and EUR)', () => {
    const bal = (l: { debit: number; credit: number }[]) =>
      l.reduce((s, x) => s + x.debit, 0) === l.reduce((s, x) => s + x.credit, 0);
    expect(bal(salesJournalLines(inv(), 'K', '6110'))).toBe(true);
    expect(bal(salesJournalLines(inv({ currency: 'EUR' }), 'K', '6110'))).toBe(true);
    expect(bal(purchaseJournalLines(inv({ kind: 'purchase' }), 'D', '5390'))).toBe(true);
    expect(bal(paymentJournalLines('purchase', 500, '2410', 'D', 'n'))).toBe(true);
  });
});
