import { describe, expect, it } from 'vitest';
import { monthGrid, payrollDate, startOfWeek, weekDays } from './calendar-logic';

describe('calendar logic', () => {
  it('starts weeks on Monday', () => {
    expect(startOfWeek('2026-12-26')).toBe('2026-12-21'); // Saturday
    expect(startOfWeek('2026-12-21')).toBe('2026-12-21');
    expect(weekDays('2026-12-27')[6]).toBe('2026-12-27');
  });
  it('builds a 42 cell month grid with in-month flags', () => {
    const g = monthGrid('2026-12-15');
    expect(g).toHaveLength(42);
    expect(g[0].date).toBe('2026-11-30');
    expect(g.filter((c) => c.inMonth)).toHaveLength(31);
  });
  it('payroll date is the 10th', () => {
    expect(payrollDate('2026-11')).toBe('2026-11-10');
  });
});
