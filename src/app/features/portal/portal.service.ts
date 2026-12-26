import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { today } from '../../core/data/dates';
import { DemoStore } from '../../core/data/demo-store';
import { matchesForClient } from '../../core/data/grant-matching';
import { profitAndLoss } from '../../core/data/ledger';
import { Invoice } from '../../core/data/models';
import { invoiceTotals } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';

export const OPEN_INVOICE: Invoice['status'][] = ['issued', 'partially_paid', 'overdue'];

/** Read model for the client portal (everything is already scoped to the signed-in client by ScopedData). */
@Injectable({ providedIn: 'root' })
export class PortalService {
  private readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);

  readonly today = today();
  readonly year = this.today.slice(0, 4);
  readonly client = computed(() => this.data.client(this.session.clientId()));
  /** Simulated permission: client employees do not see financial figures. */
  readonly canSeeFinance = computed(() => this.session.role() === 'client_owner');
  readonly accountant = computed(() => this.data.employee(this.client()?.accountantId));

  readonly openRequests = computed(() => this.data.documentRequests().filter((r) => r.status === 'open'));
  readonly requests = computed(() =>
    [...this.data.documentRequests()].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
  );
  /** Client-visible documents only. */
  readonly documents = computed(() => this.data.documents().filter((d) => d.access !== 'restricted'));

  readonly pnl = computed(() =>
    profitAndLoss(this.data.journalEntries(), `${this.year}-01-01`, `${this.year}-12-31`),
  );
  readonly bankBalance = computed(() => {
    const open = this.data.bankAccounts().reduce((s, a) => s + a.openingBalance, 0);
    return open + this.data.bankTransactions().reduce((s, t) => s + t.amount, 0);
  });
  private outstanding(kind: Invoice['kind']): number {
    return this.data
      .invoices()
      .filter((i) => i.kind === kind && OPEN_INVOICE.includes(i.status))
      .reduce((s, i) => s + invoiceTotals(i.lines).gross - i.paidAmount, 0);
  }
  readonly receivables = computed(() => this.outstanding('sales'));
  readonly payables = computed(() => this.outstanding('purchase'));
  readonly openInvoiceCount = computed(
    () => this.data.invoices().filter((i) => i.kind === 'sales' && OPEN_INVOICE.includes(i.status)).length,
  );

  readonly deadlines = computed(() =>
    this.data
      .taxDeadlines()
      .filter((d) => d.status !== 'submitted')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 3),
  );

  /** Eligible, not-yet-closed grant matches, best first. */
  readonly matches = computed(() => {
    const c = this.client();
    if (!c) return [];
    const grants = this.data.grants().filter((g) => g.deadline >= this.today);
    return matchesForClient(grants, c, this.today).filter((m) => m.eligible);
  });

  readonly users = computed(() =>
    this.store.state().users.filter((u) => u.clientId && u.clientId === this.session.clientId()),
  );

  readonly prefs = signal<Record<string, boolean>>(this.loadPrefs());
  setPref(key: string, on: boolean): void {
    this.prefs.update((p) => ({ ...p, [key]: on }));
    localStorage.setItem('mojracun.portal.prefs', JSON.stringify(this.prefs()));
  }
  private loadPrefs(): Record<string, boolean> {
    try {
      return { requests: true, deadlines: true, grants: true, messages: false, ...JSON.parse(localStorage.getItem('mojracun.portal.prefs') ?? '{}') };
    } catch {
      return { requests: true, deadlines: true, grants: true, messages: false };
    }
  }
}
