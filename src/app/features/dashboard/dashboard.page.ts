import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import {
  addDays,
  daysBetween,
  lastMonths,
  longDate,
  monthName,
  monthOf,
  today,
} from '../../core/data/dates';
import { matchesForClient } from '../../core/data/grant-matching';
import { monthlyPnl } from '../../core/data/ledger';
import { ActivityType, Cents } from '../../core/data/models';
import { invoiceTotals } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES, formatMoney } from '../../core/i18n/pipes';
import { CHARTS, Series } from '../../shared/charts/charts';
import { IconComponent } from '../../shared/ui/icon';
import {
  AvatarComponent,
  EmptyStateComponent,
  KpiComponent,
  PageHeaderComponent,
} from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';

export type DashRange = 'month' | '3m' | '6m' | 'year';

const ACTIVITY_ICON: Record<ActivityType, string> = {
  invoice_received: 'file-input',
  invoice_issued: 'receipt',
  document_uploaded: 'file-up',
  client_added: 'user-plus',
  task_completed: 'check-circle-2',
  grant_discovered: 'gift',
  payment_received: 'banknote',
  deadline_approaching: 'alarm-clock',
  entry_posted: 'book-open',
  integration_synced: 'refresh-cw',
  request_fulfilled: 'paperclip',
};

@Component({
  selector: 'app-dashboard-page',
  imports: [
    ...I18N_PIPES,
    ...CHARTS,
    RouterLink,
    IconComponent,
    AvatarComponent,
    EmptyStateComponent,
    KpiComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
  ],
  templateUrl: './dashboard.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  protected readonly data = inject(ScopedData);
  protected readonly session = inject(SessionService);
  private readonly i18n = inject(I18nService);

  protected readonly range = signal<DashRange>('6m');
  protected readonly employeeId = signal('');
  protected readonly ranges: DashRange[] = ['month', '3m', '6m', 'year'];
  protected readonly rangeKey: Record<DashRange, string> = {
    month: 'common.thisMonth',
    '3m': 'common.last3Months',
    '6m': 'common.last6Months',
    year: 'common.thisYear',
  };
  protected readonly todayIso = today();

  protected readonly firstName = computed(() => this.session.user().name.split(' ')[0]);

  /** Months covered by the range filter (min 3 so charts stay readable). */
  private readonly rangeMonths = computed(() => {
    const r = this.range();
    const ytd = Number(today().slice(5, 7));
    return r === 'month' ? 1 : r === '3m' ? 3 : r === '6m' ? 6 : ytd;
  });
  protected readonly chartMonths = computed(() => lastMonths(Math.max(3, this.rangeMonths())));
  private readonly rangeFrom = computed(() => lastMonths(this.rangeMonths())[0] + '-01');

  private readonly clients = computed(() => {
    const e = this.employeeId();
    return this.data.clients().filter((c) => !e || c.accountantId === e);
  });
  private readonly clientIds = computed(() => new Set(this.clients().map((c) => c.id)));
  private readonly inScope = (id: string | null) =>
    id ? this.clientIds().has(id) : !this.employeeId();

  protected readonly fmtMoney = (v: number) => this.money(v * 100);
  protected readonly fmtCompact = (v: number) =>
    formatMoney(v * 100, this.i18n.lang(), 'BAM', true);
  private money(c: Cents): string {
    return formatMoney(c, this.i18n.lang(), 'BAM');
  }

  // ---------- KPIs ----------
  protected readonly kpi = computed(() => {
    const t = today();
    const ids = this.clientIds();
    const clients = this.clients();
    const active = clients.filter((c) => c.status === 'active');
    const open = this.data
      .invoices()
      .filter(
        (i) =>
          ids.has(i.clientId) &&
          i.kind === 'sales' &&
          ['issued', 'partially_paid', 'overdue'].includes(i.status),
      );
    const outstanding = open.reduce((s, i) => s + invoiceTotals(i.lines).gross - i.paidAmount, 0);
    const overdue = open.filter((i) => i.status === 'overdue').length;
    const docs = this.data
      .documents()
      .filter(
        (d) => ids.has(d.clientId) && ['uploaded', 'processing', 'review'].includes(d.status),
      );
    const horizon = addDays(t, 30);
    const deadlines = this.data
      .taxDeadlines()
      .filter((d) => ids.has(d.clientId) && d.status !== 'submitted' && d.dueDate <= horizon);
    const e = this.employeeId();
    const tasks = this.data
      .tasks()
      .filter((x) => x.status !== 'done' && (!e || x.assigneeId === e));
    const grants = this.data.grants();
    const grantMatches = active.reduce(
      (n, c) => n + matchesForClient(grants, c, t).filter((m) => m.eligible).length,
      0,
    );
    return {
      total: clients.length,
      active: active.length,
      revenue: active.reduce((s, c) => s + c.monthlyFee, 0),
      outstanding,
      outstandingCount: open.length,
      overdue,
      docs: docs.length,
      review: docs.filter((d) => d.status === 'review').length,
      deadlines: deadlines.length,
      late: deadlines.filter((d) => d.dueDate < t).length,
      tasks: tasks.length,
      urgent: tasks.filter((x) => x.priority === 'urgent' || x.dueDate < t).length,
      grants: grantMatches,
    };
  });

  // ---------- Charts ----------
  private readonly hourly = computed(
    () => new Map(this.data.employees().map((e) => [e.id, e.hourlyRate])),
  );

  protected readonly trendMonths = lastMonths(12);
  protected readonly trendLabels = computed(() => this.trendMonths.map((m) => this.monthLabel(m)));
  protected readonly trendSeries = computed<Series[]>(() => {
    const clients = this.clients().filter((c) => c.status !== 'archived');
    const cost = new Map<string, number>();
    for (const te of this.data.timeEntries()) {
      if (!this.clientIds().has(te.clientId)) continue;
      const m = monthOf(te.date);
      cost.set(m, (cost.get(m) ?? 0) + te.hours * (this.hourly().get(te.employeeId) ?? 0));
    }
    return [
      {
        name: this.i18n.t('dashboard.charts.officeRevenue'),
        values: this.trendMonths.map(
          (m) =>
            clients.filter((c) => monthOf(c.createdAt) <= m).reduce((s, c) => s + c.monthlyFee, 0) /
            100,
        ),
      },
      {
        name: this.i18n.t('dashboard.charts.workCost'),
        slot: 4,
        values: this.trendMonths.map((m) => (cost.get(m) ?? 0) / 100),
      },
    ];
  });

  protected readonly pnlLabels = computed(() => this.chartMonths().map((m) => this.monthLabel(m)));
  protected readonly pnlSeries = computed<Series[]>(() => {
    const ids = this.clientIds();
    const entries = this.data.journalEntries().filter((j) => ids.has(j.clientId));
    const rows = monthlyPnl(entries, this.chartMonths());
    return [
      { name: this.i18n.t('dashboard.charts.revenue'), values: rows.map((r) => r.revenue / 100) },
      {
        name: this.i18n.t('dashboard.charts.expenses'),
        slot: 4,
        values: rows.map((r) => r.expenses / 100),
      },
    ];
  });

  protected readonly industryItems = computed(() => {
    const counts = new Map<string, number>();
    for (const c of this.clients()) counts.set(c.industry, (counts.get(c.industry) ?? 0) + 1);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({ label: this.i18n.t('enums.industry.' + k), value: v }));
  });

  protected readonly docSeries = computed<Series[]>(() => {
    const months = this.chartMonths();
    const ids = this.clientIds();
    const docs = this.data.documents().filter((d) => ids.has(d.clientId));
    const groups: [string, string[], number][] = [
      ['approved', ['approved'], 2],
      ['review', ['review'], 3],
      ['uploaded', ['uploaded', 'processing'], 1],
      ['archived', ['archived'], 8],
    ];
    return groups.map(([key, statuses, slot]) => ({
      name: this.i18n.t('status.document.' + key),
      slot,
      values: months.map(
        (m) =>
          docs.filter((d) => monthOf(d.uploadedAt) === m && statuses.includes(d.status)).length,
      ),
    }));
  });

  protected readonly taskItems = computed(() => {
    const e = this.employeeId();
    const tasks = this.data.tasks().filter((t) => !e || t.assigneeId === e);
    const order = ['new', 'in_progress', 'waiting_client', 'review', 'done'] as const;
    return order.map((s, i) => ({
      label: this.i18n.t('status.task.' + s),
      value: tasks.filter((t) => t.status === s).length,
      slot: i + 1,
    }));
  });

  protected readonly profitItems = computed(() => {
    const from = this.rangeFrom();
    const n = this.rangeMonths();
    const hours = new Map<string, number>();
    for (const te of this.data.timeEntries()) {
      if (te.date < from) continue;
      hours.set(
        te.clientId,
        (hours.get(te.clientId) ?? 0) + te.hours * (this.hourly().get(te.employeeId) ?? 0),
      );
    }
    return this.clients()
      .filter((c) => c.status === 'active')
      .map((c) => ({
        label: c.name,
        value: Math.round((c.monthlyFee * n - (hours.get(c.id) ?? 0)) / 100),
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  });

  // ---------- Feed & deadlines ----------
  protected readonly feed = computed(() => {
    const from = this.rangeFrom();
    return this.data
      .activities()
      .filter((a) => a.at.slice(0, 10) >= from && this.inScope(a.clientId))
      .slice(0, 9)
      .map((a) => ({ ...a, icon: ACTIVITY_ICON[a.type] ?? 'activity' }));
  });

  protected readonly deadlineRows = computed(() => {
    const t = today();
    const ids = this.clientIds();
    return this.data
      .taxDeadlines()
      .filter((d) => ids.has(d.clientId) && d.status !== 'submitted')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 8)
      .map((d) => {
        const left = daysBetween(t, d.dueDate);
        return {
          ...d,
          left,
          client: this.data.client(d.clientId),
          who: this.data.employee(d.responsibleId),
          state: left < 0 ? 'overdue' : d.status,
        };
      });
  });

  protected tone(left: number): string {
    return left < 0 ? 'badge-danger' : left <= 5 ? 'badge-warning' : 'badge-neutral';
  }

  protected activityText(a: { type: string; params: Record<string, string> }): string {
    return this.i18n.t('activity.' + a.type, a.params);
  }

  private monthLabel(m: string): string {
    return monthName(m, this.i18n.lang(), true);
  }

  protected readonly greetDate = computed(() => longDate(today(), this.i18n.lang()));
}
