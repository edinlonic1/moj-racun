import { describe, expect, it } from 'vitest';
import { TaxRule } from '../../core/data/models';
import { validateTaxRule } from './tax-rules.logic';
import { PlanCatalog, yearlyPrice } from '../admin/plans';

const rule = (id: string, from: string, to: string | null): TaxRule => ({
  id,
  code: 'PDV17',
  name: { bs: '', en: '' },
  rate: 17,
  validFrom: from,
  validTo: to,
});

describe('validateTaxRule', () => {
  const existing = [rule('a', '2006-01-01', '2025-12-31')];
  it('rejects overlap for the same code', () => {
    expect(validateTaxRule(rule('n', '2025-06-01', null), existing)).toBe('overlap');
  });
  it('accepts a following period', () => {
    expect(validateTaxRule(rule('n', '2026-01-01', null), existing)).toBeNull();
  });
  it('ignores itself when editing and rejects inverted range', () => {
    expect(validateTaxRule(rule('a', '2006-01-01', '2020-01-01'), existing)).toBeNull();
    expect(validateTaxRule(rule('n', '2030-01-01', '2029-01-01'), existing)).toBe('range');
  });
});

describe('plans', () => {
  it('yearly price applies 15% discount', () => {
    expect(yearlyPrice(10000)).toBe(102000);
    expect(PlanCatalog).toBeDefined();
  });
});
