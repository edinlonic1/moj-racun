import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { addMonths, monthName, today } from '../../core/data/dates';
import { monthlyPnl } from '../../core/data/ledger';
import { matchGrant } from '../../core/data/grant-matching';
import { AccountingService } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { formatMoney, formatNumber, I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { BarChartComponent, DonutChartComponent, DonutItem, LineChartComponent, RankBarsComponent, Series } from '../../shared/charts/charts';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { downloadCsv, printElement } from '../accounting/export-util';
import { effectiveStatus } from '../invoicing/invoicing.logic';
import {
  AGING_BUCKETS, DOC_STATUSES, aging, cumulativeClients, docsByMonth, monthRange, productivity, profitability, serviceRevenue,
} from './reports.logic';

type ReportId = 'revenue' | 'expenses' | 'profitability' | 'services' | 'productivity' | 'hours' | 'documents' | 'outstanding' | 'grants' | 'growth';
interface ReportDef { id: ReportId; icon: string; dated: boolean }
const REPORTS: ReportDef[] = [
  { id: 'revenue', icon: 'trending-up', dated: true },
  { id: 'expenses', icon: 'trending-down', dated: true },
  { id: 'profitability', icon: 'coins', dated: true },
  { id: 'services', icon: 'pie-chart', dated: true },
  { id: 'productivity', icon: 'gauge', dated: true },
  { id: 'hours', icon: 'clock', dated: true },
  { id: 'documents', icon: 'files', dated: true },
  { id: 'outstanding', icon: 'receipt', dated: false },
  { id: 'grants', icon: 'gift', dated: false },
  { id: 'growth', icon: 'users', dated: true },
];

/** [display text, raw value for CSV] */
type Cell = readonly [string, string | number];
interface View {
  chart: 'bar' | 'stacked' | 'line' | 'donut' | 'rank';
  labels?: string[];
  series?: Series[];
  items?: DonutItem[];
  fmt: (v: number) => string;
  head: string[];
  right: boolean[];
  rows: Cell[][];
  foot?: Cell[];
}

@Component({
  selector: 'app-reports-page',
  imports: [...I18N_PIPES, PageHeaderComponent, EmptyStateComponent, IconComponent, BarChartComponent, LineChartComponent, DonutChartComponent, RankBarsComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'reports.title' | t" [subtitle]="'reports.subtitle' | t" />
      <div class="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
        <nav class="card p-2 lg:sticky lg:top-4" [attr.aria-label]="'reports.title' | t">
          @for (r of reports; track r.id) {
            <button type="button" class="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] cursor-pointer hover:bg-surface-3"
              [class.bg-accent-soft]="r.id === current()" [class.text-accent]="r.id === current()" [class.font-semibold]="r.id === current()" (click)="current.set(r.id)">
              <app-icon [name]="r.icon" [size]="16" /><span class="truncate">{{ 'reports.r.' + r.id + '.name' | t }}</span>
            </button>
          }
        </nav>

        <section class="min-w-0">
          <div class="card mb-4"><div class="card-body pt-4 flex flex-wrap items-end gap-3">
            <div><label class="label" for="rp-client">{{ 'common.client' | t }}</label>
              <select id="rp-client" class="select min-w-52" (change)="client.set(val($event))"><option value="all">{{ 'common.allClients' | t }}</option>@for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select></div>
            <div><label class="label" for="rp-from">{{ 'reports.fromMonth' | t }}</label><input id="rp-from" type="month" class="input" [value]="from()" [max]="to()" (change)="setFrom($event)" [disabled]="!def().dated" /></div>
            <div><label class="label" for="rp-to">{{ 'reports.toMonth' | t }}</label><input id="rp-to" type="month" class="input" [value]="to()" [min]="from()" (change)="setTo($event)" [disabled]="!def().dated" /></div>
            <div class="flex gap-1.5 pb-0.5">
              @for (p of presets; track p) { <button type="button" class="chip" [disabled]="!def().dated" (click)="preset(p)">{{ 'reports.preset' + p | t }}</button> }
            </div>
          </div></div>

          <div class="card" #sheet>
            <div class="card-header">
              <div class="min-w-0"><div class="card-title">{{ 'reports.r.' + current() + '.name' | t }}</div>
                <div class="text-xs text-muted mt-0.5">{{ 'reports.r.' + current() + '.desc' | t }}@if (!def().dated) { · {{ 'reports.notDated' | t }} }</div></div>
              <div class="flex gap-2 no-print">
                <button type="button" class="btn btn-secondary btn-sm" (click)="exportCsv()"><app-icon name="download" [size]="14" />{{ 'common.exportCsv' | t }}</button>
                <button type="button" class="btn btn-secondary btn-sm" (click)="print()"><app-icon name="printer" [size]="14" />{{ 'reports.printPdf' | t }}</button>
              </div>
            </div>
            <div class="card-body">
              @if (view().rows.length === 0) {
                <app-empty icon="bar-chart-3" [title]="'common.noData' | t" />
              } @else {
                @switch (view().chart) {
                  @case ('bar') { <app-bar-chart [labels]="view().labels ?? []" [series]="view().series ?? []" [height]="260" [fmt]="view().fmt" [fmtAxis]="axisFmt()" [ariaLabel]="'reports.r.' + current() + '.name' | t" /> }
                  @case ('stacked') { <app-bar-chart [labels]="view().labels ?? []" [series]="view().series ?? []" [stacked]="true" [height]="260" [fmt]="view().fmt" [fmtAxis]="axisFmt()" [ariaLabel]="'reports.r.' + current() + '.name' | t" /> }
                  @case ('line') { <app-line-chart [labels]="view().labels ?? []" [series]="view().series ?? []" [height]="260" [fmt]="view().fmt" [fmtAxis]="axisFmt()" [ariaLabel]="'reports.r.' + current() + '.name' | t" /> }
                  @case ('donut') { <app-donut-chart [items]="view().items ?? []" [fmt]="view().fmt" [ariaLabel]="'reports.r.' + current() + '.name' | t" /> }
                  @case ('rank') { <app-rank-bars [items]="view().items ?? []" [fmt]="view().fmt" /> }
                }
                <div class="overflow-x-auto mt-5 -mx-1"><table class="table">
                  <thead><tr>@for (h of view().head; track $index) { <th [class.num]="view().right[$index]">{{ h }}</th> }</tr></thead>
                  <tbody>@for (r of view().rows; track $index) {
                    <tr>@for (c of r; track $index) { <td [class.num]="view().right[$index]">{{ c[0] }}</td> }</tr>
                  }</tbody>
                  @if (view().foot; as f) { <tfoot><tr class="font-semibold bg-surface-2">@for (c of f; track $index) { <td [class.num]="view().right[$index]">{{ c[0] }}</td> }</tr></tfoot> }
                </table></div>
              }
            </div>
          </div>
        </section>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportsPage {
  private readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  protected readonly reports = REPORTS;
  protected readonly presets = [6, 12] as const;
  protected readonly current = signal<ReportId>('revenue');
  protected readonly client = signal('all');
  protected readonly to = signal(today().slice(0, 7));
  protected readonly from = signal(addMonths(today(), -5).slice(0, 7));
  protected readonly clients = this.data.activeClients;
  protected readonly def = computed(() => REPORTS.find((r) => r.id === this.current()) ?? REPORTS[0]);

  private readonly months = computed(() => monthRange(this.from(), this.to()));
  private readonly scopedClients = computed(() => {
    const c = this.client();
    return this.data.clients().filter((x) => x.status !== 'archived' && (c === 'all' || x.id === c));
  });
  private readonly ids = computed(() => new Set(this.scopedClients().map((c) => c.id)));

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected setFrom(e: Event): void {
    const v = this.val(e);
    if (/^\d{4}-\d{2}$/.test(v)) this.from.set(v);
  }
  protected setTo(e: Event): void {
    const v = this.val(e);
    if (/^\d{4}-\d{2}$/.test(v)) this.to.set(v);
  }
  protected preset(n: number): void {
    this.to.set(today().slice(0, 7));
    this.from.set(addMonths(today(), -(n - 1)).slice(0, 7));
  }

  private lang(): string {
    return this.i18n.lang();
  }
  private money = (v: number) => formatMoney(Math.round(v), this.lang());
  private moneyCompact = (v: number) => formatMoney(Math.round(v), this.lang(), 'BAM', true);
  /** Axis ticks use compact amounts ("1 mil. KM"); tooltips and table keep full precision. */
  protected readonly axisFmt = computed(() => (this.view().fmt === this.money ? this.moneyCompact : this.view().fmt));
  private n0 = (v: number) => formatNumber(v, this.lang(), 0);
  private mc = (v: number): Cell => [this.money(v), v / 100];
  private nc = (v: number, digits = 0): Cell => [formatNumber(v, this.lang(), digits), v];
  private tc = (s: string): Cell => [s, s];
  private monthLabel = (ym: string, short = false) => (short ? `${monthName(ym, this.lang(), true)} ${ym.slice(2, 4)}` : `${monthName(ym, this.lang())} ${ym.slice(0, 4)}`);
  private t = (k: string) => this.i18n.t(k);

  protected readonly view = computed<View>(() => {
    const months = this.months();
    const ids = this.ids();
    const clients = this.scopedClients();
    const name = new Map(this.data.clients().map((c) => [c.id, c.name]));
    const entries = this.data.journalEntries().filter((e) => ids.has(e.clientId));
    const t = this.t;
    const labels = months.map((m) => this.monthLabel(m, true));
    const empty: View = { chart: 'bar', fmt: this.money, head: [], right: [], rows: [] };
    if (!months.length) return empty;

    switch (this.current()) {
      case 'revenue':
      case 'expenses': {
        const isRev = this.current() === 'revenue';
        const pnl = monthlyPnl(entries, months);
        const vals = pnl.map((p) => (isRev ? p.revenue : p.expenses));
        const total = vals.reduce((a, b) => a + b, 0);
        return {
          chart: 'bar', labels, fmt: this.money,
          series: [{ name: t(isRev ? 'reports.col.revenue' : 'reports.col.expenses'), values: vals, slot: isRev ? 1 : 3 }],
          head: [t('common.period'), t(isRev ? 'reports.col.revenue' : 'reports.col.expenses'), t('reports.col.profit')],
          right: [false, true, true],
          rows: pnl.map((p, i) => [this.tc(this.monthLabel(p.month)), this.mc(vals[i]), this.mc(p.profit)]),
          foot: [this.tc(t('common.total')), this.mc(total), this.mc(pnl.reduce((s, p) => s + p.profit, 0))],
        };
      }
      case 'profitability': {
        const rows = profitability(clients, this.data.timeEntries(), this.data.employees(), months).sort((a, b) => b.margin - a.margin);
        const sumOf = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
        const fee = sumOf((r) => r.fee);
        const cost = sumOf((r) => r.cost);
        return {
          chart: 'rank', fmt: this.money,
          items: rows.slice(0, 12).map((r) => ({ label: name.get(r.clientId) ?? '', value: Math.max(0, r.margin) })),
          head: [t('common.client'), t('reports.col.fee'), t('reports.col.hours'), t('reports.col.cost'), t('reports.col.margin'), '%'],
          right: [false, true, true, true, true, true],
          rows: rows.map((r) => [this.tc(name.get(r.clientId) ?? ''), this.mc(r.fee), this.nc(r.hours), this.mc(r.cost), this.mc(r.margin), this.nc(r.marginPct, 1)]),
          foot: [this.tc(t('common.total')), this.mc(fee), this.nc(sumOf((r) => r.hours)), this.mc(cost), this.mc(fee - cost), this.nc(fee ? Math.round(((fee - cost) / fee) * 1000) / 10 : 0, 1)],
        };
      }
      case 'services': {
        const rev = serviceRevenue(clients, months);
        const keys = Object.keys(rev) as AccountingService[];
        const total = keys.reduce((s, k) => s + rev[k], 0);
        return {
          chart: 'donut', fmt: this.money,
          items: keys.map((k) => ({ label: t('enums.service.' + k), value: rev[k] })),
          head: [t('reports.col.service'), t('reports.col.revenue'), t('reports.col.share')],
          right: [false, true, true],
          rows: keys.map((k) => [this.tc(t('enums.service.' + k)), this.mc(rev[k]), this.nc(total ? (rev[k] / total) * 100 : 0, 1)]),
          foot: [this.tc(t('common.total')), this.mc(total), this.nc(100, 0)],
        };
      }
      case 'productivity': {
        const rows = productivity(this.data.employees(), this.data.timeEntries().filter((e) => ids.has(e.clientId)), this.data.tasks().filter((x) => !x.clientId || ids.has(x.clientId)), months);
        const nm = new Map(this.data.employees().map((e) => [e.id, e.name]));
        return {
          chart: 'bar', fmt: this.n0,
          labels: rows.map((r) => (nm.get(r.employeeId) ?? '').split(' ')[0]),
          series: [{ name: t('reports.col.hours'), values: rows.map((r) => r.hours) }, { name: t('reports.col.tasksDone'), values: rows.map((r) => r.tasksDone) }],
          head: [t('common.employee'), t('reports.col.hours'), t('reports.col.clients'), t('reports.col.tasksDone')],
          right: [false, true, true, true],
          rows: rows.map((r) => [this.tc(nm.get(r.employeeId) ?? ''), this.nc(r.hours), this.nc(r.clients), this.nc(r.tasksDone)]),
        };
      }
      case 'hours': {
        const set = new Set(months);
        const per = clients
          .map((c) => ({ c, h: this.data.timeEntries().filter((e) => e.clientId === c.id && set.has(e.date.slice(0, 7))).reduce((s, e) => s + e.hours, 0) }))
          .sort((a, b) => b.h - a.h);
        const total = per.reduce((s, x) => s + x.h, 0);
        return {
          chart: 'rank', fmt: this.n0,
          items: per.slice(0, 12).map((x) => ({ label: x.c.name, value: x.h })),
          head: [t('common.client'), t('reports.col.hours'), t('reports.col.share')],
          right: [false, true, true],
          rows: per.map((x) => [this.tc(x.c.name), this.nc(x.h), this.nc(total ? (x.h / total) * 100 : 0, 1)]),
          foot: [this.tc(t('common.total')), this.nc(total), this.nc(100)],
        };
      }
      case 'documents': {
        const docs = this.data.documents().filter((d) => ids.has(d.clientId));
        const rows = docsByMonth(docs, months);
        const sourceTotals = (['office', 'portal', 'email', 'integration'] as const).map((s) => ({ s, n: docs.filter((d) => this.months().includes(d.uploadedAt.slice(0, 7)) && d.source === s).length }));
        return {
          chart: 'stacked', fmt: this.n0, labels,
          series: DOC_STATUSES.map((s) => ({ name: t('status.document.' + s), values: rows.map((r) => r.counts[s]) })),
          head: [t('common.period'), ...DOC_STATUSES.map((s) => t('status.document.' + s)), t('common.total'), ...sourceTotals.map((x) => t('enums.source.' + x.s))],
          right: [false, ...DOC_STATUSES.map(() => true), true, ...sourceTotals.map(() => true)],
          rows: rows.map((r) => {
            const inMonth = docs.filter((d) => d.uploadedAt.slice(0, 7) === r.month);
            return [this.tc(this.monthLabel(r.month)), ...DOC_STATUSES.map((s) => this.nc(r.counts[s])), this.nc(inMonth.length), ...sourceTotals.map((x) => this.nc(inMonth.filter((d) => d.source === x.s).length))];
          }),
          foot: [this.tc(t('common.total')), ...DOC_STATUSES.map((s) => this.nc(rows.reduce((a, r) => a + r.counts[s], 0))), this.nc(sourceTotals.reduce((a, x) => a + x.n, 0)), ...sourceTotals.map((x) => this.nc(x.n))],
        };
      }
      case 'outstanding': {
        const now = today();
        const a = aging(this.data.invoices().filter((i) => ids.has(i.clientId)).map((i) => ({ ...i, status: effectiveStatus(i, now) })), now);
        const partner = (id: string) => this.data.partnerName(id);
        const total = AGING_BUCKETS.reduce((s, b) => s + a.totals[b], 0);
        return {
          chart: 'bar', fmt: this.money, labels: AGING_BUCKETS.map((b) => b + ' ' + t('common.days')),
          series: [{ name: t('reports.col.open'), values: AGING_BUCKETS.map((b) => a.totals[b]), slot: 3 }],
          head: [t('reports.col.invoice'), t('common.client'), t('reports.col.partner'), t('common.dueDate'), t('reports.col.daysPast'), t('reports.col.bucket'), t('reports.col.open')],
          right: [false, false, false, false, true, false, true],
          rows: a.rows.map((r) => [this.tc(r.invoice.number), this.tc(name.get(r.invoice.clientId) ?? ''), this.tc(partner(r.invoice.partnerId)), this.tc(r.invoice.dueDate.split('-').reverse().join('.')), this.nc(r.daysPastDue), this.tc(r.bucket), this.mc(r.open)]),
          foot: [this.tc(t('common.total')), this.tc(''), this.tc(''), this.tc(''), this.tc(''), this.tc(''), this.mc(total)],
        };
      }
      case 'grants': {
        const now = today();
        const cats = new Map<string, { grants: number; eligible: number; budget: number }>();
        for (const g of this.data.grants()) {
          const cur = cats.get(g.category) ?? { grants: 0, eligible: 0, budget: 0 };
          cur.grants++;
          cur.budget += g.totalBudget;
          cur.eligible += clients.filter((c) => matchGrant(g, c, now).eligible).length;
          cats.set(g.category, cur);
        }
        const list = [...cats.entries()].sort((a, b) => b[1].eligible - a[1].eligible);
        return {
          chart: 'bar', fmt: this.n0, labels: list.map(([k]) => t('enums.grantCategory.' + k)),
          series: [{ name: t('reports.col.grants'), values: list.map(([, v]) => v.grants) }, { name: t('reports.col.eligible'), values: list.map(([, v]) => v.eligible) }],
          head: [t('common.category'), t('reports.col.grants'), t('reports.col.eligible'), t('reports.col.budget')],
          right: [false, true, true, true],
          rows: list.map(([k, v]) => [this.tc(t('enums.grantCategory.' + k)), this.nc(v.grants), this.nc(v.eligible), this.mc(v.budget)]),
        };
      }
      case 'growth': {
        const all = this.data.clients().filter((c) => this.client() === 'all' || c.id === this.client());
        const cum = cumulativeClients(all, months);
        return {
          chart: 'line', fmt: this.n0, labels,
          series: [{ name: t('reports.col.clientsTotal'), values: cum }],
          head: [t('common.period'), t('reports.col.newClients'), t('reports.col.clientsTotal')],
          right: [false, true, true],
          rows: months.map((m, i) => [this.tc(this.monthLabel(m)), this.nc(all.filter((c) => c.createdAt.slice(0, 7) === m).length), this.nc(cum[i])]),
        };
      }
    }
  });

  protected exportCsv(): void {
    const v = this.view();
    downloadCsv(`report-${this.current()}.csv`, [v.head, ...v.rows.map((r) => r.map((c) => c[1])), ...(v.foot ? [v.foot.map((c) => c[1])] : [])]);
    this.toast.success('tax.vat.toast.exported');
  }
  protected print(): void {
    const el = this.sheet()?.nativeElement;
    if (el) printElement(el, this.t('reports.r.' + this.current() + '.name'));
  }
}
