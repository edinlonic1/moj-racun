import { describe, expect, it } from 'vitest';
import { Client, Invoice } from '../../core/data/models';
import { aging, agingBucket, cumulativeClients, monthRange, profitability, serviceRevenue } from './reports.logic';

const client = (id: string, fee: number, created: string, services: Client['services']): Client =>
  ({ id, monthlyFee: fee, createdAt: created, status: 'active', services }) as Client;

describe('reports.logic', () => {
  it('builds month ranges', () => {
    expect(monthRange('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthRange('2027-01', '2026-01')).toEqual([]);
  });
  it('buckets aging', () => {
    expect([0, 30, 31, 60, 61, 90, 91].map(agingBucket)).toEqual(['0-30', '0-30', '31-60', '31-60', '61-90', '61-90', '90+']);
  });
  it('ages only open sales invoices', () => {
    const inv = (id: string, due: string, status: Invoice['status'], paid = 0): Invoice => ({
      id, clientId: 'c', kind: 'sales', number: id, partnerId: 'p', issueDate: '2026-01-01', dueDate: due, currency: 'BAM',
      lines: [{ description: '', quantity: 1, unitPrice: 10000, vatRate: 0, discountPct: 0 }], status, paidAmount: paid, note: '',
    });
    const a = aging([inv('a', '2026-10-01', 'overdue'), inv('b', '2026-12-30', 'issued'), inv('c', '2026-10-01', 'paid', 10000), inv('d', '2026-12-01', 'partially_paid', 4000)], '2026-12-26');
    expect(a.rows.map((r) => r.invoice.id)).toEqual(['a', 'd', 'b']);
    expect(a.totals['61-90']).toBe(10000);
    expect(a.totals['0-30']).toBe(6000 + 10000);
  });
  it('computes margin from hours x hourly rate', () => {
    const rows = profitability([client('c', 100000, '2025-01-01', ['vat'])], [{ id: 't', employeeId: 'e', clientId: 'c', date: '2026-11-03', hours: 2, service: 'vat' }], [{ id: 'e', hourlyRate: 3000 }], ['2026-11', '2026-12']);
    expect(rows[0]).toMatchObject({ fee: 200000, hours: 2, cost: 6000, margin: 194000 });
  });
  it('splits fees across services without losing cents', () => {
    const r = serviceRevenue([client('c', 10000, '2025-01-01', ['vat', 'payroll', 'grants'])], ['2026-11']);
    expect(r.vat + r.payroll + r.grants).toBe(10000);
  });
  it('counts clients cumulatively', () => {
    expect(cumulativeClients([{ createdAt: '2026-10-05' }, { createdAt: '2026-11-20' }], ['2026-09', '2026-10', '2026-11'])).toEqual([0, 1, 2]);
  });
});
