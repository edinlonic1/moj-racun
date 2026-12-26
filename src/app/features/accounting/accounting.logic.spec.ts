import { describe, expect, it } from 'vitest';
import { JournalEntry, JournalLine } from '../../core/data/models';
import {
  balanceSheet,
  buildReversal,
  canReverse,
  cashFlow,
  ledgerFor,
  nextEntryNumber,
  trialBalance,
  trialBalanced,
  sumTrial,
  validateEntry,
} from './accounting.logic';

const L = (accountCode: string, debit: number, credit: number): JournalLine => ({
  accountCode,
  debit,
  credit,
  description: '',
});
const E = (
  id: string,
  date: string,
  lines: JournalLine[],
  status: JournalEntry['status'] = 'posted',
): JournalEntry => ({
  id,
  clientId: 'c1',
  number: `NK-${date.slice(0, 4)}-${id.padStart(4, '0')}`,
  date,
  description: id,
  source: { type: 'manual' },
  status,
  lines,
  createdBy: 'e1',
  createdAt: date,
});
const accounts = [
  { code: '2410', postable: true, active: true },
  { code: '2010', postable: true, active: true },
  { code: '20', postable: false, active: true },
  { code: '6010', postable: true, active: true },
];

describe('validateEntry', () => {
  it('accepts a balanced entry', () => {
    expect(validateEntry([L('2410', 100, 0), L('6010', 0, 100)], accounts)).toEqual([]);
  });
  it('rejects unbalanced, one line, both sides and non-postable', () => {
    expect(validateEntry([L('2410', 100, 0), L('6010', 0, 90)], accounts)).toContain('unbalanced');
    expect(validateEntry([L('2410', 100, 100)], accounts)).toEqual(
      expect.arrayContaining(['minLines', 'bothSides']),
    );
    expect(validateEntry([L('20', 100, 0), L('6010', 0, 100)], accounts)).toContain('notPostable');
  });
  it('ignores blank lines', () => {
    expect(validateEntry([L('2410', 5, 0), L('6010', 0, 5), L('', 0, 0)], accounts)).toEqual([]);
  });
});

describe('numbering and reversal', () => {
  it('uses next free sequence per client and year', () => {
    const es = [E('1', '2026-01-01', []), E('7', '2026-02-01', [])];
    expect(nextEntryNumber(es, 'c1', '2026')).toBe('NK-2026-0008');
    expect(nextEntryNumber(es, 'c1', '2027')).toBe('NK-2027-0001');
    expect(nextEntryNumber(es, 'c2', '2026')).toBe('NK-2026-0001');
  });
  it('swaps debit and credit', () => {
    const o = E('1', '2026-01-01', [L('2410', 100, 0), L('6010', 0, 100)]);
    const r = buildReversal(o, 'r1', 'NK-2026-0002', '2026-01-05', 'e1', 'now');
    expect(r.lines[0]).toMatchObject({ debit: 0, credit: 100 });
    expect(r.reversalOfId).toBe('1');
    expect(canReverse(o)).toBe(true);
    expect(canReverse(r)).toBe(false);
  });
});

describe('ledger, trial balance, statements', () => {
  const es = [
    E('1', '2026-01-10', [L('2010', 117, 0), L('6010', 0, 100), L('4700', 0, 17)]),
    E('2', '2026-02-10', [L('2410', 117, 0), L('2010', 0, 117)]),
    E('3', '2026-02-12', [L('5500', 10, 0), L('2410', 0, 10)]),
    E('4', '2026-02-13', [L('5500', 99, 0), L('2410', 0, 99)], 'draft'),
  ];
  it('ledger has opening and running balance, ignores drafts', () => {
    const l = ledgerFor(es, { code: '2410', nature: 'debit' }, '2026-02-01', '2026-12-31');
    expect(l.opening).toBe(0);
    expect(l.rows.map((r) => r.balance)).toEqual([117, 107]);
    expect(l.closing).toBe(107);
    const l2 = ledgerFor(es, { code: '2010', nature: 'debit' }, '2026-02-01', '2026-12-31');
    expect(l2.opening).toBe(117);
    expect(l2.closing).toBe(0);
  });
  it('trial balance balances and splits opening / turnover', () => {
    const rows = trialBalance(es, '2026-02-01', '2026-02-28');
    const t = sumTrial(rows);
    expect(trialBalanced(t)).toBe(true);
    expect(rows.find((r) => r.code === '2010')).toMatchObject({
      openDebit: 117,
      turnCredit: 117,
      closeDebit: 0,
    });
  });
  it('balance sheet balances with current result', () => {
    const b = balanceSheet(es, '2026-12-31');
    expect(b.totalAssets).toBe(b.totalEquityLiabilities);
    expect(b.currentResult).toBe(100 - 10);
  });
  it('cash flow classifies customer receipts and fees', () => {
    const cf = cashFlow(es, '2026-02-01', '2026-02-28');
    expect(cf.opening).toBe(0);
    expect(cf.lines.find((x) => x.category === 'customers')?.inflow).toBe(117);
    expect(cf.lines.find((x) => x.category === 'otherOperating')?.outflow).toBe(10);
    expect(cf.closing).toBe(107);
  });
});

describe('seed data consistency', () => {
  it('every active client has a balanced trial balance and balance sheet', async () => {
    const { createSeed } = await import('../../core/data/seed/seed');
    const s = createSeed();
    for (const c of s.clients.filter((x) => x.status !== 'archived')) {
      const entries = s.journalEntries.filter((e) => e.clientId === c.id);
      const t = sumTrial(trialBalance(entries, '2000-01-01', '2100-01-01'));
      expect(trialBalanced(t), c.id).toBe(true);
      const b = balanceSheet(entries, '2100-01-01');
      expect(b.totalAssets, c.id).toBe(b.totalEquityLiabilities);
    }
  });
});
