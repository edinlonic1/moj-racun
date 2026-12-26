import { describe, expect, it } from 'vitest';
import { accumulatedAt, monthCharge, monthsDepreciated, yearlySchedule } from './assets.logic';

const a = { cost: 120000, depreciationRatePct: 20, acquisitionDate: '2025-01-15' };

describe('assets.logic', () => {
  it('does not depreciate the acquisition month', () => {
    expect(monthsDepreciated('2025-01-15', '2025-01')).toBe(0);
    expect(monthsDepreciated('2025-01-15', '2025-02')).toBe(1);
    expect(monthsDepreciated('2025-01-15', '2024-06')).toBe(0);
  });
  it('is straight-line: 20% of 1200,00 = 20,00 per month', () => {
    expect(monthCharge(a, '2025-02')).toBe(2000);
    expect(accumulatedAt(a, '2026-01')).toBe(24000);
  });
  it('caps accumulated depreciation at cost', () => {
    expect(accumulatedAt(a, '2040-01')).toBe(120000);
    expect(monthCharge(a, '2040-01')).toBe(0);
  });
  it('yearly schedule sums to cost and ends at zero book value', () => {
    const s = yearlySchedule(a);
    expect(s.reduce((x, r) => x + r.charge, 0)).toBe(120000);
    expect(s[s.length - 1].bookValue).toBe(0);
    expect(s[0].year).toBe(2025);
  });
  it('handles rates that do not divide evenly without drift', () => {
    const b = { cost: 100000, depreciationRatePct: 33.33, acquisitionDate: '2024-03-01' };
    const s = yearlySchedule(b);
    expect(s.reduce((x, r) => x + r.charge, 0)).toBe(s[s.length - 1].closing);
  });
});
