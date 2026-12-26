import { Injectable, computed, inject } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { daysBetween, today } from '../../core/data/dates';
import { DemoStore, newId, nowIso } from '../../core/data/demo-store';
import {
  GrantStatus,
  MatchResult,
  grantStatus,
  matchGrant,
} from '../../core/data/grant-matching';
import { ApplicationStatus, Cents, Grant, GrantApplication } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'interested',
  'eligibility',
  'preparing',
  'submitted',
  'approved',
  'rejected',
];
export const IN_PROGRESS: ApplicationStatus[] = [
  'interested',
  'eligibility',
  'preparing',
  'submitted',
];

export interface GrantRow {
  grant: Grant;
  status: GrantStatus;
  daysLeft: number;
  isNew: boolean;
}

/** MojPoticaj read model + commands. Matching is computed on the fly from client attributes (deterministic). */
@Injectable({ providedIn: 'root' })
export class GrantsService {
  private readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly wf = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  readonly today = today();
  readonly clients = this.data.activeClients;
  readonly employees = this.data.employees;
  readonly applications = this.data.grantApplications;

  readonly rows = computed<GrantRow[]>(() =>
    this.data.grants().map((grant) => ({
      grant,
      status: grantStatus(grant, this.today),
      daysLeft: daysBetween(this.today, grant.deadline),
      isNew:
        grantStatus(grant, this.today) !== 'upcoming' &&
        daysBetween(grant.publishedAt, this.today) <= 7,
    })),
  );
  readonly institutions = computed(() => [...new Set(this.rows().map((r) => r.grant.institution))].sort());
  readonly areas = computed(() => [...new Set(this.rows().map((r) => this.i18n.text(r.grant.area)))].sort());

  /** All client × grant matches (27 × ~17, cheap). Recomputed only when data changes. */
  readonly allMatches = computed<MatchResult[]>(() => {
    const grants = this.data.grants();
    return this.clients().flatMap((c) => grants.map((g) => matchGrant(g, c, this.today)));
  });
  readonly eligibleMatches = computed(() => this.allMatches().filter((m) => m.eligible));
  readonly potentialFunding = computed<Cents>(() =>
    this.eligibleMatches().reduce((s, m) => s + (this.grant(m.grantId)?.amountMax ?? 0), 0),
  );
  readonly inProgress = computed(() => this.applications().filter((a) => IN_PROGRESS.includes(a.status)));

  grant(id: string): Grant | undefined {
    return this.data.grants().find((g) => g.id === id);
  }
  title(id: string): string {
    const g = this.grant(id);
    return g ? this.i18n.text(g.title) : id;
  }
  matchesForClient(clientId: string): MatchResult[] {
    return this.allMatches()
      .filter((m) => m.clientId === clientId)
      .sort((a, b) => b.score - a.score);
  }
  matchesForGrant(grantId: string): MatchResult[] {
    return this.allMatches()
      .filter((m) => m.grantId === grantId)
      .sort((a, b) => b.score - a.score);
  }
  applicationFor(grantId: string, clientId: string): GrantApplication | undefined {
    return this.applications().find((a) => a.grantId === grantId && a.clientId === clientId);
  }
  /** Notifications already sent to clients (office view needs all clients of the office, not just portal scope). */
  readonly sentNotifications = computed(() => {
    const ids = new Set(this.data.clients().map((c) => c.id));
    return this.store
      .state()
      .notifications.filter(
        (n) =>
          n.clientId !== null &&
          ids.has(n.clientId) &&
          (n.key === 'portal.grantSuggested' || n.key === 'portal.applicationStatus'),
      )
      .sort((a, b) => b.at.localeCompare(a.at));
  });
  suggestedTo(grantId: string, clientId: string): boolean {
    return this.sentNotifications().some(
      (n) => n.key === 'portal.grantSuggested' && n.clientId === clientId && n.params['grantId'] === grantId,
    );
  }

  notifyClient(clientId: string, grantId: string, silent = false): void {
    const g = this.grant(grantId);
    if (!g) return;
    this.wf.notify(
      clientId,
      'portal.grantSuggested',
      { grant: this.i18n.text(g.title), grantId },
      '/portal/grants',
    );
    this.wf.logActivity('grant_discovered', clientId, { grant: this.i18n.text(g.title) });
    if (!silent) this.toast.success('grants.toast.clientNotified');
  }

  startApplication(grantId: string, clientId: string, notify = true): GrantApplication | null {
    const g = this.grant(grantId);
    const client = this.data.client(clientId);
    if (!g || !client) return null;
    const existing = this.applicationFor(grantId, clientId);
    if (existing) {
      this.toast.info('grants.toast.alreadyExists');
      return existing;
    }
    const at = nowIso();
    const requested = Math.round((g.amountMin + g.amountMax) / 2 / 10000) * 10000;
    const app: GrantApplication = {
      id: newId('ga'),
      officeId: this.session.officeId(),
      grantId,
      clientId,
      status: 'interested',
      assigneeId: client.accountantId,
      amountRequested: requested,
      notes: '',
      updatedAt: at,
      clientNotified: notify,
      history: [{ at, status: 'interested', actor: this.session.user().name }],
    };
    this.store.update('grantApplications', (l) => [app, ...l]);
    this.wf.logActivity('grant_discovered', clientId, { grant: this.i18n.text(g.title) });
    this.wf.audit('grant.application.start', `${client.name}: ${this.i18n.text(g.title)}`);
    if (notify) this.notifyClient(clientId, grantId, true);
    this.toast.success('grants.toast.applicationStarted', { client: client.name });
    return app;
  }

  moveApplication(id: string, status: ApplicationStatus, notifyClient: boolean): void {
    const app = this.applications().find((a) => a.id === id);
    if (!app || app.status === status) return;
    const at = nowIso();
    this.store.update('grantApplications', (l) =>
      l.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              updatedAt: at,
              history: [...a.history, { at, status, actor: this.session.user().name }],
            }
          : a,
      ),
    );
    this.wf.audit('grant.application.status', `${this.title(app.grantId)} → ${status}`);
    if (notifyClient) {
      this.wf.notify(
        app.clientId,
        'portal.applicationStatus',
        { grant: this.title(app.grantId), status: this.i18n.t('status.application.' + status) },
        '/portal/grants',
      );
    }
    this.toast.success('grants.toast.moved', { status: this.i18n.t('status.application.' + status) });
  }

  updateApplication(
    id: string,
    patch: Partial<Pick<GrantApplication, 'assigneeId' | 'amountRequested' | 'notes' | 'clientNotified'>>,
  ): void {
    this.store.update('grantApplications', (l) =>
      l.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: nowIso() } : a)),
    );
  }
}
