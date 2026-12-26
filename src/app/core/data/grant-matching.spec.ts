import { describe, expect, it } from 'vitest';
import { createSeed } from './seed/seed';
import { grantStatus, matchGrant } from './grant-matching';
import { profitAndLoss } from './ledger';

describe('grant matching', () => {
  const s = createSeed(new Date('2026-12-26T10:00:00Z'));
  const today = '2026-12-26';
  const grant = (id: string) => s.grants.find((g) => g.id === id)!;
  const client = (id: string) => s.clients.find((c) => c.id === id)!;

  it('matches the USK small business grant to Una Trade', () => {
    const r = matchGrant(grant('g03'), client('c01'), today);
    expect(r.eligible).toBe(true);
    expect(r.score).toBe(100);
  });

  it('explains a miss: women entrepreneurship for a male-owned company', () => {
    const r = matchGrant(grant('g04'), client('c01'), today);
    expect(r.eligible).toBe(false);
    expect(r.missing.map((m) => m.key)).toContain('womenMiss');
  });

  it('caps closed calls', () => {
    expect(grantStatus(grant('g16'), today)).toBe('closed');
    expect(matchGrant(grant('g16'), client('c07'), today).score).toBeLessThanOrEqual(40);
  });

  it('derives profit from posted entries', () => {
    const pnl = profitAndLoss(s.journalEntries.filter((j) => j.clientId === 'c01'));
    expect(pnl.revenue).toBeGreaterThan(0);
    expect(pnl.profit).toBe(pnl.revenue - pnl.expenses);
  });
});
