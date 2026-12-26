import { describe, expect, it } from 'vitest';
import { BankTransaction, Invoice } from '../../core/data/models';
import { accountBalance, canApply, cashBalance, nextCashNumber, reconciliationSummary, sparkPoints, suggestMatches } from './banking.logic';

const inv = (over: Partial<Invoice>): Invoice => ({
  id: 'i1',
  clientId: 'c1',
  kind: 'sales',
  number: '001-C1/2026',
  partnerId: 'p',
  issueDate: '2026-12-01',
  dueDate: '2026-12-31',
  currency: 'BAM',
  lines: [{ description: 'x', quantity: 1, unitPrice: 10000, vatRate: 17, discountPct: 0 }],
  status: 'issued',
  paidAmount: 0,
  note: '',
  ...over,
});
const tx = (over: Partial<BankTransaction>): BankTransaction => ({
  id: 't1',
  bankAccountId: 'a1',
  clientId: 'c1',
  date: '2026-12-10',
  description: '',
  counterparty: '',
  reference: '',
  amount: 11700,
  status: 'unmatched',
  ...over,
});

describe('banking logic', () => {
  const acc = { id: 'a1', openingBalance: 1000, currency: 'BAM' as const };
  it('suggests high when amount and reference match, medium for amount only', () => {
    const hi = suggestMatches(tx({ reference: '001-C1/2026' }), acc, [inv({})]);
    expect(hi[0].confidence).toBe('high');
    const med = suggestMatches(tx({}), acc, [inv({})]);
    expect(med[0].confidence).toBe('medium');
  });
  it('suggests low for partial payments with reference and nothing for other direction/client', () => {
    expect(suggestMatches(tx({ amount: 5000, reference: '001-C1/2026' }), acc, [inv({})])[0].confidence).toBe('low');
    expect(suggestMatches(tx({ amount: -11700 }), acc, [inv({})])).toEqual([]);
    expect(suggestMatches(tx({}), acc, [inv({ clientId: 'c2' })])).toEqual([]);
  });
  it('canApply blocks overpayment', () => {
    expect(canApply(tx({ amount: 11700 }), acc, inv({}))).toBe(true);
    expect(canApply(tx({ amount: 20000 }), acc, inv({}))).toBe(false);
  });
  it('balances and reconciliation', () => {
    const txs = [tx({ amount: 500, status: 'matched' }), tx({ id: 't2', amount: -100 })];
    expect(accountBalance(acc, txs)).toBe(1400);
    const s = reconciliationSummary(1400, 1500, txs);
    expect(s).toEqual({ difference: -100, unbooked: -100, unexplained: 0 });
    expect(cashBalance([{ amount: 5 }, { amount: -2 }])).toBe(3);
    expect(nextCashNumber([{ number: 'BL-006' }])).toBe('BL-007');
    expect(sparkPoints([1, 2, 3], 10, 10).split(' ')).toHaveLength(3);
  });
});

describe('seed reconciliation', () => {
  it('statement vs 2410 differs only by unbooked lines for BAM accounts', async () => {
    const { createSeed } = await import('../../core/data/seed/seed');
    const { ledgerFor } = await import('../accounting/accounting.logic');
    const s = createSeed();
    for (const a of s.bankAccounts.filter((x) => x.currency === 'BAM')) {
      const txs = s.bankTransactions.filter((t) => t.bankAccountId === a.id);
      const book = ledgerFor(s.journalEntries.filter((e) => e.clientId === a.clientId), { code: '2410', nature: 'debit' }).closing;
      expect(reconciliationSummary(accountBalance(a, txs), book, txs).unexplained, a.id).toBe(0);
    }
  });
});
