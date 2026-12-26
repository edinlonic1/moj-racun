import { Injectable, inject, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore, newId } from '../../core/data/demo-store';
import {
  Currency,
  Invoice,
  InvoiceLine,
  IsoDate,
  JournalLine,
  Partner,
} from '../../core/data/models';
import { convert } from '../../core/data/money';
import { I18nService } from '../../core/i18n/i18n.service';
import { formatMoney } from '../../core/i18n/pipes';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { AccountingService } from '../accounting/accounting.service';
import {
  DEFAULT_TEMPLATE,
  applyPayment,
  grossOf,
  nextInvoiceNumber,
  paymentJournalLines,
  purchaseJournalLines,
  salesJournalLines,
} from './invoicing.logic';

export interface InvoiceInput {
  id?: string;
  clientId: string;
  kind: Invoice['kind'];
  partnerId: string;
  /** Sales: generated when empty. Purchases: the supplier's number. */
  number?: string;
  issueDate: IsoDate;
  dueDate: IsoDate;
  currency: Currency;
  lines: InvoiceLine[];
  note: string;
}

const TEMPLATE_KEY = 'mojracun.invoiceTemplates';

/** Invoicing commands. Production: API endpoints with the same names. */
@Injectable({ providedIn: 'root' })
export class InvoicingService {
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly workflow = inject(WorkflowService);
  private readonly accounting = inject(AccountingService);
  private readonly i18n = inject(I18nService);

  /** Numbering template per client (settings modal). */
  readonly templates = signal<Record<string, string>>(this.loadTemplates());

  private loadTemplates(): Record<string, string> {
    try {
      return JSON.parse(localStorage.getItem(TEMPLATE_KEY) ?? '{}') as Record<string, string>;
    } catch {
      return {};
    }
  }
  templateFor(clientId: string): string {
    return this.templates()[clientId] ?? DEFAULT_TEMPLATE;
  }
  setTemplate(clientId: string, template: string): void {
    this.templates.update((t) => ({ ...t, [clientId]: template }));
    localStorage.setItem(TEMPLATE_KEY, JSON.stringify(this.templates()));
  }

  private client(id: string) {
    return this.store.state().clients.find((c) => c.id === id);
  }
  private partnerName(id: string): string {
    return this.store.state().partners.find((p) => p.id === id)?.name ?? '';
  }

  previewNumber(clientId: string, issueDate: IsoDate): string {
    return nextInvoiceNumber(
      this.store.state().invoices,
      clientId,
      clientId.toUpperCase(),
      issueDate.slice(0, 4),
      this.templateFor(clientId),
    );
  }

  /** Save as draft (kept editable, no ledger impact). */
  saveDraft(input: InvoiceInput): Invoice {
    const existing = input.id
      ? this.store.state().invoices.find((i) => i.id === input.id)
      : undefined;
    const supplied = input.number?.trim();
    const number = existing
      ? input.kind === 'purchase' && supplied
        ? supplied
        : existing.number
      : input.kind === 'sales'
        ? this.previewNumber(input.clientId, input.issueDate)
        : supplied || 'UF-' + Date.now().toString(36).toUpperCase();
    const inv: Invoice = {
      ...(existing ?? { id: newId('inv'), status: 'draft' as const, paidAmount: 0 }),
      clientId: input.clientId,
      kind: input.kind,
      number,
      partnerId: input.partnerId,
      issueDate: input.issueDate,
      dueDate: input.dueDate,
      currency: input.currency,
      lines: input.lines,
      note: input.note,
    };
    this.store.update('invoices', (list) =>
      existing ? list.map((i) => (i.id === inv.id ? inv : i)) : [...list, inv],
    );
    return inv;
  }

  /** Issue a sales invoice / book a purchase invoice: posts the journal entry and links it. */
  issue(id: string, account?: string): Invoice | null {
    const inv = this.store.state().invoices.find((i) => i.id === id);
    if (!inv || inv.status !== 'draft' || !this.session.allowed('invoice.issue')) return null;
    const client = this.client(inv.clientId);
    const name = this.partnerName(inv.partnerId);
    const lines: JournalLine[] =
      inv.kind === 'sales'
        ? salesJournalLines(inv, name, account ?? (client?.industry === 'trade' ? '6010' : '6110'))
        : purchaseJournalLines(inv, name, account ?? '5390');
    const je = this.accounting.postEntry({
      clientId: inv.clientId,
      date: inv.issueDate,
      description: `${inv.kind === 'sales' ? 'Izlazna' : 'Ulazna'} faktura ${inv.number} – ${name}`,
      source: { type: 'invoice', id: inv.id },
      lines,
    });
    const issued: Invoice = { ...inv, status: 'issued', journalEntryId: je.id };
    this.store.update('invoices', (list) => list.map((i) => (i.id === id ? issued : i)));
    this.workflow.logActivity(inv.kind === 'sales' ? 'invoice_issued' : 'invoice_received', inv.clientId, {
      number: inv.number,
      partner: name,
    });
    this.workflow.audit('invoice.issue', inv.number);
    return issued;
  }

  /** Record a payment (bank or cash) and post D bank / C 2010 (sales) or D 4320 / C bank (purchase). */
  recordPayment(
    id: string,
    payment: { amount: number; date: IsoDate; cashAccount: '2410' | '2430' },
  ): boolean {
    const inv = this.store.state().invoices.find((i) => i.id === id);
    if (!inv || (inv.status !== 'issued' && inv.status !== 'partially_paid' && inv.status !== 'overdue')) return false;
    const remaining = grossOf(inv) - inv.paidAmount;
    const amount = Math.min(payment.amount, remaining);
    if (amount <= 0) return false;
    const upd = applyPayment(inv, amount);
    const name = this.partnerName(inv.partnerId);
    const bam = convert(amount, inv.currency, 'BAM');
    this.accounting.postEntry({
      clientId: inv.clientId,
      date: payment.date,
      description: `${inv.kind === 'sales' ? 'Naplata' : 'Plaćanje'} ${inv.number}`,
      source: { type: 'bank' },
      lines: paymentJournalLines(inv.kind, bam, payment.cashAccount, name, inv.number),
    });
    this.store.update('invoices', (list) => list.map((i) => (i.id === id ? { ...i, ...upd } : i)));
    if (inv.kind === 'sales') {
      this.workflow.logActivity('payment_received', inv.clientId, {
        amount: formatMoney(amount, this.i18n.lang(), inv.currency),
      });
    }
    return true;
  }

  /** Storno: drafts are simply cancelled; issued unpaid invoices get a reversing journal entry. */
  cancel(id: string): boolean {
    const inv = this.store.state().invoices.find((i) => i.id === id);
    if (!inv || inv.status === 'cancelled' || inv.paidAmount > 0) return false;
    if (inv.status !== 'draft') {
      if (!this.session.allowed('invoice.issue')) return false;
      const je = this.store.state().journalEntries.find((e) => e.id === inv.journalEntryId);
      // Invoices from document approval carry a DRAFT entry: discard it instead of reversing.
      if (je?.status === 'draft') this.accounting.deleteDraft(je.id);
      else if (je && !this.accounting.reverse(je.id)) return false;
    }
    this.store.update('invoices', (list) =>
      list.map((i) => (i.id === id ? { ...i, status: 'cancelled' as const } : i)),
    );
    this.workflow.audit('invoice.cancel', inv.number);
    return true;
  }

  // ---------- Partners ----------

  savePartner(input: Omit<Partner, 'id'> & { id?: string }): Partner {
    const p: Partner = { ...input, id: input.id ?? newId('p') };
    this.store.update('partners', (list) =>
      input.id ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p],
    );
    return p;
  }

}
