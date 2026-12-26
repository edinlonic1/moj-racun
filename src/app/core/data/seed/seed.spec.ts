import { describe, expect, it } from 'vitest';
import { createSeed, unbalancedEntries } from './seed';

describe('demo seed', () => {
  const s = createSeed(new Date('2026-12-26T10:00:00Z'));

  it('meets the dataset size requirements', () => {
    expect(s.offices.length).toBe(3);
    expect(s.clients.length).toBeGreaterThanOrEqual(25);
    expect(s.employees.length).toBeGreaterThanOrEqual(10);
    expect(s.invoices.length).toBeGreaterThanOrEqual(50);
    expect(s.journalEntries.flatMap((j) => j.lines).length).toBeGreaterThanOrEqual(100);
    expect(s.documents.length).toBeGreaterThanOrEqual(30);
    expect(s.tasks.length).toBeGreaterThanOrEqual(20);
    expect(s.grants.length).toBeGreaterThanOrEqual(15);
    expect(new Set(s.payrollRuns.map((r) => r.period)).size).toBeGreaterThanOrEqual(3);
  });

  it('keeps every journal entry balanced and referentially consistent', () => {
    expect(unbalancedEntries(s)).toEqual([]);
    const accounts = new Set(s.accounts.filter((a) => a.postable).map((a) => a.code));
    const clientIds = new Set(s.clients.map((c) => c.id));
    for (const je of s.journalEntries) {
      expect(clientIds.has(je.clientId)).toBe(true);
      for (const l of je.lines) expect(accounts.has(l.accountCode), l.accountCode).toBe(true);
    }
    const invoiceIds = new Set(s.invoices.map((i) => i.id));
    for (const t of s.bankTransactions)
      if (t.matchedInvoiceId) expect(invoiceIds.has(t.matchedInvoiceId)).toBe(true);
    const empIds = new Set(s.employees.map((e) => e.id));
    for (const t of s.tasks) expect(empIds.has(t.assigneeId)).toBe(true);
    for (const inv of s.invoices)
      expect(s.partners.find((p) => p.id === inv.partnerId)?.clientId).toBe(inv.clientId);
  });

  it('is deterministic', () => {
    const again = createSeed(new Date('2026-12-26T10:00:00Z'));
    expect(again.invoices.map((i) => i.number)).toEqual(s.invoices.map((i) => i.number));
  });
});
