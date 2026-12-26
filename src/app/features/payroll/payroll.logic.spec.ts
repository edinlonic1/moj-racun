import { describe, expect, it } from 'vitest';
import { calculatePayroll } from '../../core/data/payroll';
import { isBalanced } from '../../core/data/ledger';
import { absenceDays, payrollJournalLines, runTotals } from './payroll.logic';

describe('payroll.logic', () => {
  const lines = [calculatePayroll('a', 200000), calculatePayroll('b', 350000)];
  it('sums run totals and balances the journal entry', () => {
    const t = runTotals(lines);
    expect(t.gross).toBe(550000);
    expect(t.cost).toBe(t.gross + t.employer);
    expect(isBalanced({ lines: payrollJournalLines(t, '2026-11') })).toBe(true);
  });
  it('counts working days only', () => {
    expect(absenceDays('2026-12-21', '2026-12-27')).toBe(5);
    expect(absenceDays('2026-12-05', '2026-12-06')).toBe(0);
    expect(absenceDays('2026-12-10', '2026-12-01')).toBe(0);
  });
});
