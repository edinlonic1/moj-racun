import { describe, expect, it } from 'vitest';
import { planIncludes } from './permissions';

describe('subscription tiers', () => {
  it('gates modules by minimum plan', () => {
    expect(planIncludes('starter', 'accounting')).toBe(true);
    expect(planIncludes('starter', 'payroll')).toBe(false);
    expect(planIncludes('professional', 'payroll')).toBe(true);
    expect(planIncludes('professional', 'reports')).toBe(false);
    expect(planIncludes('professional', 'assistant')).toBe(false);
    expect(planIncludes('business', 'reports')).toBe(true);
    expect(planIncludes('business', 'automation')).toBe(true);
    expect(planIncludes('enterprise', 'integrations')).toBe(true);
  });
});
