import { Invoice, JournalEntry } from '../../core/data/models';

/** Route (with ?open=) of the document an entry was generated from, if the app has a screen for it. */
export function sourceLink(
  source: JournalEntry['source'],
  invoices: readonly Invoice[],
): { url: string; query: Record<string, string> } | null {
  if (!source.id) return null;
  switch (source.type) {
    case 'invoice': {
      const inv = invoices.find((i) => i.id === source.id);
      return inv
        ? { url: inv.kind === 'sales' ? '/invoicing/sales' : '/invoicing/purchases', query: { open: inv.id } }
        : null;
    }
    case 'document':
      return { url: '/documents', query: { open: source.id } };
    case 'payroll':
      return { url: '/payroll/runs', query: {} };
    case 'bank':
      return { url: '/banking/transactions', query: {} };
    default:
      return null;
  }
}
