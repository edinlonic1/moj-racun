import { describe, expect, it } from 'vitest';
import { Invoice, JournalEntry, Partner } from '../../core/data/models';
import { deadlineStatus, vatDueDate, vatFormFields, vatPeriod, vatWarnings } from './tax.logic';

const inv = (id: string, kind: Invoice['kind'], date: string, price: number, je?: string): Invoice => ({
  id, clientId: 'c1', kind, number: id, partnerId: 'p1', issueDate: date, dueDate: date, currency: 'BAM',
  lines: [{ description: 'x', quantity: 1, unitPrice: price, vatRate: 17, discountPct: 0 }],
  status: 'issued', paidAmount: 0, journalEntryId: je, note: '',
});
const partners: Partner[] = [{ id: 'p1', clientId: 'c1', name: 'P', kind: 'customer', jib: '', city: '', email: '' }];
const je = (id: string, date: string, acc: string, d: number, c: number, status: JournalEntry['status'] = 'posted'): JournalEntry => ({
  id, clientId: 'c1', number: id, date, description: '', source: { type: 'manual' }, status,
  lines: [{ accountCode: acc, debit: d, credit: c, description: '' }], createdBy: 'x', createdAt: '',
});

describe('tax.logic', () => {
  const entries = [je('j1', '2026-11-05', '4700', 0, 1700), je('j2', '2026-11-06', '2700', 340, 0)];
  const invoices = [inv('s1', 'sales', '2026-11-05', 10000, 'j1'), inv('b1', 'purchase', '2026-11-06', 2000, 'j2')];
  it('computes output, input and balance', () => {
    const p = vatPeriod('c1', '2026-11', invoices, partners, entries);
    expect(p.outputVat).toBe(1700);
    expect(p.inputVat).toBe(340);
    expect(p.balance).toBe(1360);
    expect(p.ledgerOutput).toBe(1700);
    const f = vatFormFields(p);
    expect(f.find((x) => x.no === '51')?.amount).toBe(1360);
    expect(f.find((x) => x.no === '52')?.amount).toBe(0);
  });
  it('warns about missing supplier JIB and ledger mismatch', () => {
    const p = vatPeriod('c1', '2026-11', invoices, partners, [entries[0]]);
    const codes = vatWarnings({ vatNumber: '1' }, p, [entries[0]], 'c1', '2026-11').map((w) => w.code);
    expect(codes).toContain('missingJib');
    expect(codes).toContain('unbooked');
    expect(codes).toContain('ledgerMismatch');
    expect(vatWarnings({ vatNumber: null }, p, [], 'c1', '2026-11')[0].code).toBe('notInVat');
  });
  it('flags overdue deadlines and due dates', () => {
    expect(deadlineStatus({ status: 'pending', dueDate: '2026-01-10' }, '2026-02-01')).toBe('overdue');
    expect(deadlineStatus({ status: 'submitted', dueDate: '2026-01-10' }, '2026-02-01')).toBe('submitted');
    expect(vatDueDate('2026-12')).toBe('2027-01-10');
  });
});
