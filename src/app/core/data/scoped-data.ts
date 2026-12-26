import { Injectable, computed, inject } from '@angular/core';
import { SessionService } from '../auth/session.service';
import { DemoStore } from './demo-store';
import { Client, DemoState, Employee } from './models';

type WithClient = { clientId: string | null };

/**
 * Tenant boundary for the UI: every collection here is already filtered to the active office,
 * and for portal users to their own client. Features must read data through this service,
 * never straight from DemoStore.state(). (Production: the API enforces the same rule per request.)
 */
@Injectable({ providedIn: 'root' })
export class ScopedData {
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly s = this.store.state;

  readonly clients = computed<Client[]>(() => {
    const officeId = this.session.officeId();
    const clientId = this.session.clientId();
    return this.s().clients.filter(
      (c) => c.officeId === officeId && (!clientId || c.id === clientId),
    );
  });
  /** Clients excluding archived ones. */
  readonly activeClients = computed(() => this.clients().filter((c) => c.status !== 'archived'));
  private readonly clientIds = computed(() => new Set(this.clients().map((c) => c.id)));

  readonly employees = computed<Employee[]>(() =>
    this.s().employees.filter((e) => e.officeId === this.session.officeId()),
  );

  readonly invoices = this.byClient('invoices');
  readonly partners = this.byClient('partners');
  readonly contracts = this.byClient('contracts');
  readonly messages = this.byClient('messages');
  readonly clientEmployees = this.byClient('clientEmployees');
  readonly journalEntries = this.byClient('journalEntries');
  readonly bankAccounts = this.byClient('bankAccounts');
  readonly bankTransactions = this.byClient('bankTransactions');
  readonly cashEntries = this.byClient('cashEntries');
  readonly documents = this.byClient('documents');
  readonly documentRequests = this.byClient('documentRequests');
  readonly timeEntries = this.byClient('timeEntries');
  readonly taxDeadlines = this.byClient('taxDeadlines');
  readonly payrollRuns = this.byClient('payrollRuns');
  readonly absences = this.byClient('absences');
  readonly fixedAssets = this.byClient('fixedAssets');
  readonly grantApplications = this.byClient('grantApplications');

  /** Tasks: office-wide tasks (clientId null) are hidden from portal users. */
  readonly tasks = computed(() =>
    this.s().tasks.filter(
      (t) =>
        t.officeId === this.session.officeId() &&
        (t.clientId ? this.clientIds().has(t.clientId) : !this.session.isClient()),
    ),
  );
  readonly activities = computed(() =>
    this.s()
      .activities.filter(
        (a) =>
          a.officeId === this.session.officeId() &&
          (!a.clientId || this.clientIds().has(a.clientId)),
      )
      .filter((a) => !this.session.isClient() || a.clientId === this.session.clientId())
      .sort((a, b) => b.at.localeCompare(a.at)),
  );
  readonly notifications = computed(() => {
    const clientId = this.session.clientId();
    return this.s()
      .notifications.filter(
        (n) => n.officeId === this.session.officeId() && n.clientId === clientId,
      )
      .sort((a, b) => b.at.localeCompare(a.at));
  });
  readonly integrations = computed(() =>
    this.s().integrations.filter((i) => i.officeId === this.session.officeId()),
  );
  readonly automations = computed(() =>
    this.s().automations.filter((a) => a.officeId === this.session.officeId()),
  );

  // Shared reference data (not tenant-owned)
  readonly accounts = computed(() => this.s().accounts);
  readonly taxRules = computed(() => this.s().taxRules);
  readonly grants = computed(() => this.s().grants);

  client(id: string | null | undefined): Client | undefined {
    return id ? this.clients().find((c) => c.id === id) : undefined;
  }
  employee(id: string | null | undefined): Employee | undefined {
    return id ? this.s().employees.find((e) => e.id === id) : undefined;
  }
  partnerName(id: string): string {
    return this.s().partners.find((p) => p.id === id)?.name ?? '—';
  }

  private byClient<K extends keyof DemoState>(key: K) {
    return computed(() => {
      const ids = this.clientIds();
      return (this.s()[key] as unknown as WithClient[]).filter(
        (x) => x.clientId !== null && ids.has(x.clientId),
      ) as unknown as DemoState[K];
    });
  }
}
