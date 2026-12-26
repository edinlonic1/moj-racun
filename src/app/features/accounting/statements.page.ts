import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { IconComponent } from '../../shared/ui/icon';
import { NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import {
  CASH_CATEGORIES,
  balanceSheet,
  cashFlow,
  incomeStatement,
  mergeGroups,
  previousPeriod,
  sumTrial,
  trialBalance,
} from './accounting.logic';
import { csvAmount, downloadCsv, printElement } from './export-util';
import { WorkContext } from './work-context';
import { WorkFilterComponent } from './work-filter';

type Tab = 'balance' | 'income' | 'cash' | 'summary';

@Component({
  selector: 'app-statements-page',
  imports: [...I18N_PIPES, PageHeaderComponent, NoticeComponent, IconComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'accounting.st.title' | t" [subtitle]="'accounting.st.subtitle' | t" [demo]="true">
        <button type="button" class="btn btn-secondary" (click)="print(sheet)">
          <app-icon name="printer" [size]="15" />{{ 'accounting.st.printPdf' | t }}
        </button>
        <button type="button" class="btn btn-secondary" (click)="exportCsv()">
          <app-icon name="download" [size]="15" />{{ 'common.exportCsv' | t }}
        </button>
      </app-page-header>

      <app-notice tone="warning"><strong>{{ 'accounting.st.demoTitle' | t }}</strong> {{ 'accounting.st.demoText' | t }}</app-notice>

      <div class="card my-4"><div class="card-body pt-4 flex flex-wrap items-end gap-4">
        <app-work-filter />
        <label class="flex items-center gap-2 text-[13px] pb-2 cursor-pointer">
          <input type="checkbox" [checked]="compare()" (change)="compare.set(!compare())" />
          {{ 'accounting.st.compare' | t }}
        </label>
      </div></div>

      <div class="tabs mb-4" role="tablist">
        @for (t of tabs; track t) {
          <button type="button" role="tab" class="tab" [class.active]="tab() === t" (click)="tab.set(t)">{{ 'accounting.st.tab.' + t | t }}</button>
        }
      </div>

      <div class="card" #sheet>
        <div class="card-header">
          <div>
            <div class="card-title">{{ 'accounting.st.tab.' + tab() | t }} – {{ client()?.name }}</div>
            <div class="text-xs text-muted">
              @if (tab() === 'balance') {
                {{ 'accounting.st.asOf' | t }} {{ period().to | date }}
              } @else {
                {{ period().from | date }} – {{ period().to | date }}
              }
              · JIB {{ client()?.jib }} · {{ 'accounting.st.demoShort' | t }}
            </div>
          </div>
        </div>

        @switch (tab()) {
          @case ('balance') {
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-0 lg:gap-6 px-5 pb-5 [&>*]:min-w-0">
              <div>
                <h3 class="text-[13px] font-semibold mb-2">{{ 'accounting.st.assets' | t }}</h3>
                <div class="overflow-x-auto"><table class="table">
                  <thead><tr><th>{{ 'common.name' | t }}</th><th class="num">{{ 'accounting.st.current' | t }}</th>@if (compare()) {<th class="num">{{ 'accounting.st.previous' | t }}</th>}</tr></thead>
                  <tbody>
                    @for (r of assetRows(); track r.code) {
                      <tr><td><span class="tabular text-muted mr-2">{{ r.code }}</span>{{ name(r.code) }}</td><td class="num">{{ r.cur | money }}</td>@if (compare()) {<td class="num text-muted">{{ r.prev | money }}</td>}</tr>
                    }
                  </tbody>
                  <tfoot><tr class="font-bold bg-surface-3"><td>{{ 'accounting.st.totalAssets' | t }}</td><td class="num">{{ bs().totalAssets | money }}</td>@if (compare()) {<td class="num">{{ bsPrev().totalAssets | money }}</td>}</tr></tfoot>
                </table></div>
              </div>
              <div class="mt-6 lg:mt-0">
                <h3 class="text-[13px] font-semibold mb-2">{{ 'accounting.st.equityLiabilities' | t }}</h3>
                <div class="overflow-x-auto"><table class="table">
                  <thead><tr><th>{{ 'common.name' | t }}</th><th class="num">{{ 'accounting.st.current' | t }}</th>@if (compare()) {<th class="num">{{ 'accounting.st.previous' | t }}</th>}</tr></thead>
                  <tbody>
                    @for (r of liabRows(); track r.code) {
                      <tr><td><span class="tabular text-muted mr-2">{{ r.code }}</span>{{ name(r.code) }}</td><td class="num">{{ r.cur | money }}</td>@if (compare()) {<td class="num text-muted">{{ r.prev | money }}</td>}</tr>
                    }
                    <tr><td>{{ 'accounting.st.priorResult' | t }}</td><td class="num">{{ bs().priorResult | money }}</td>@if (compare()) {<td class="num text-muted">{{ bsPrev().priorResult | money }}</td>}</tr>
                    <tr><td>{{ 'accounting.st.currentResult' | t }}</td><td class="num" [class.text-danger]="bs().currentResult < 0">{{ bs().currentResult | money }}</td>@if (compare()) {<td class="num text-muted">{{ bsPrev().currentResult | money }}</td>}</tr>
                  </tbody>
                  <tfoot><tr class="font-bold bg-surface-3"><td>{{ 'accounting.st.totalEquityLiabilities' | t }}</td><td class="num">{{ bs().totalEquityLiabilities | money }}</td>@if (compare()) {<td class="num">{{ bsPrev().totalEquityLiabilities | money }}</td>}</tr></tfoot>
                </table></div>
              </div>
            </div>
            <div class="px-5 pb-5 text-[13px]">
              @if (bs().totalAssets === bs().totalEquityLiabilities) {
                <span class="badge badge-success"><app-icon name="check-circle-2" [size]="13" />{{ 'accounting.st.bsBalanced' | t }}</span>
              } @else {
                <span class="badge badge-danger">{{ 'accounting.st.bsUnbalanced' | t }}</span>
              }
            </div>
          }
          @case ('income') {
            <div class="px-5 pb-5 overflow-x-auto">
              <div class="overflow-x-auto"><table class="table">
                <thead><tr><th>{{ 'common.name' | t }}</th><th class="num">{{ 'accounting.st.current' | t }}</th>@if (compare()) {<th class="num">{{ 'accounting.st.previous' | t }}</th><th class="num">{{ 'accounting.st.change' | t }}</th>}</tr></thead>
                <tbody>
                  <tr class="bg-surface-2 font-semibold"><td colspan="4">{{ 'accounting.st.revenue' | t }}</td></tr>
                  @for (r of revRows(); track r.code) {
                    <tr><td><span class="tabular text-muted mr-2">{{ r.code }}</span>{{ name(r.code) }}</td><td class="num">{{ r.cur | money }}</td>@if (compare()) {<td class="num text-muted">{{ r.prev | money }}</td><td class="num" [class.text-success]="r.cur >= r.prev" [class.text-danger]="r.cur < r.prev">{{ pct(r.cur, r.prev) }}</td>}</tr>
                  }
                  <tr class="font-semibold"><td>{{ 'accounting.st.totalRevenue' | t }}</td><td class="num">{{ is().totalRevenue | money }}</td>@if (compare()) {<td class="num">{{ isPrev().totalRevenue | money }}</td><td class="num">{{ pct(is().totalRevenue, isPrev().totalRevenue) }}</td>}</tr>
                  <tr class="bg-surface-2 font-semibold"><td colspan="4">{{ 'accounting.st.expenses' | t }}</td></tr>
                  @for (r of expRows(); track r.code) {
                    <tr><td><span class="tabular text-muted mr-2">{{ r.code }}</span>{{ name(r.code) }}</td><td class="num">{{ r.cur | money }}</td>@if (compare()) {<td class="num text-muted">{{ r.prev | money }}</td><td class="num">{{ pct(r.cur, r.prev) }}</td>}</tr>
                  }
                  <tr class="font-semibold"><td>{{ 'accounting.st.totalExpenses' | t }}</td><td class="num">{{ is().totalExpenses | money }}</td>@if (compare()) {<td class="num">{{ isPrev().totalExpenses | money }}</td><td class="num">{{ pct(is().totalExpenses, isPrev().totalExpenses) }}</td>}</tr>
                </tbody>
                <tfoot>
                  <tr class="font-bold bg-surface-3"><td>{{ (is().profit >= 0 ? 'accounting.st.profit' : 'accounting.st.loss') | t }}</td><td class="num" [class.text-danger]="is().profit < 0">{{ is().profit | money }}</td>@if (compare()) {<td class="num">{{ isPrev().profit | money }}</td><td class="num">{{ pct(is().profit, isPrev().profit) }}</td>}</tr>
                </tfoot>
              </table></div>
            </div>
          }
          @case ('cash') {
            <div class="px-5 pb-5 overflow-x-auto">
              <div class="overflow-x-auto"><table class="table">
                <thead><tr><th>{{ 'common.name' | t }}</th><th class="num">{{ 'accounting.st.inflow' | t }}</th><th class="num">{{ 'accounting.st.outflow' | t }}</th><th class="num">{{ 'accounting.st.net' | t }}</th>@if (compare()) {<th class="num">{{ 'accounting.st.previous' | t }}</th>}</tr></thead>
                <tbody>
                  <tr class="bg-surface-2 font-medium"><td [attr.colspan]="compare() ? 5 : 4">{{ 'accounting.st.cashOpening' | t }}: <span class="tabular">{{ cf().opening | money }}</span></td></tr>
                  @for (l of cf().lines; track l.category; let i = $index) {
                    <tr>
                      <td>{{ 'accounting.st.cat.' + l.category | t }}</td>
                      <td class="num">{{ l.inflow | money }}</td>
                      <td class="num">{{ l.outflow | money }}</td>
                      <td class="num" [class.text-danger]="l.inflow - l.outflow < 0">{{ l.inflow - l.outflow | money }}</td>
                      @if (compare()) {<td class="num text-muted">{{ cfPrev().lines[i].inflow - cfPrev().lines[i].outflow | money }}</td>}
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="font-bold bg-surface-3"><td colspan="3">{{ 'accounting.st.netChange' | t }}</td><td class="num">{{ cf().net | money }}</td>@if (compare()) {<td class="num">{{ cfPrev().net | money }}</td>}</tr>
                  <tr class="font-bold"><td colspan="3">{{ 'accounting.st.cashClosing' | t }}</td><td class="num">{{ cf().closing | money }}</td>@if (compare()) {<td class="num">{{ cfPrev().closing | money }}</td>}</tr>
                </tfoot>
              </table></div>
              <p class="mt-3 text-xs text-muted">{{ 'accounting.st.cashNote' | t }}</p>
            </div>
          }
          @default {
            <div class="px-5 pb-5 overflow-x-auto">
              <div class="overflow-x-auto"><table class="table">
                <thead><tr><th>{{ 'accounting.tb.class' | t }}</th><th class="num">{{ 'accounting.tb.turnover' | t }} {{ 'common.debit' | t }}</th><th class="num">{{ 'accounting.tb.turnover' | t }} {{ 'common.credit' | t }}</th><th class="num">{{ 'accounting.closing' | t }} {{ 'common.debit' | t }}</th><th class="num">{{ 'accounting.closing' | t }} {{ 'common.credit' | t }}</th></tr></thead>
                <tbody>
                  @for (c of summary(); track c.cls) {
                    <tr><td>{{ c.cls }} – {{ 'accounting.tb.classes.' + c.cls | t }}</td><td class="num">{{ c.sum.turnDebit | money }}</td><td class="num">{{ c.sum.turnCredit | money }}</td><td class="num">{{ c.sum.closeDebit | money }}</td><td class="num">{{ c.sum.closeCredit | money }}</td></tr>
                  }
                </tbody>
                <tfoot><tr class="font-bold bg-surface-3"><td>{{ 'accounting.tb.grandTotal' | t }}</td><td class="num">{{ sumAll().turnDebit | money }}</td><td class="num">{{ sumAll().turnCredit | money }}</td><td class="num">{{ sumAll().closeDebit | money }}</td><td class="num">{{ sumAll().closeCredit | money }}</td></tr></tfoot>
              </table></div>
            </div>
          }
        }
        <div class="px-5 pb-4 text-[11px] text-subtle">{{ 'accounting.st.demoText' | t }}</div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatementsPage {
  private readonly data = inject(ScopedData);
  private readonly ctx = inject(WorkContext);
  private readonly i18n = inject(I18nService);

  protected readonly tabs: Tab[] = ['balance', 'income', 'cash', 'summary'];
  protected readonly tab = signal<Tab>('balance');
  protected readonly compare = signal(true);
  protected readonly period = this.ctx.period;
  protected readonly client = computed(() => this.data.client(this.ctx.single()));
  private readonly prev = computed(() => previousPeriod(this.period().from, this.period().to));
  private readonly entries = computed(() =>
    this.data.journalEntries().filter((e) => e.clientId === this.ctx.single()),
  );

  protected readonly bs = computed(() => balanceSheet(this.entries(), this.period().to));
  protected readonly bsPrev = computed(() => balanceSheet(this.entries(), this.prev().to));
  protected readonly assetRows = computed(() => mergeGroups(this.bs().assets, this.bsPrev().assets));
  protected readonly liabRows = computed(() => mergeGroups(this.bs().liabilities, this.bsPrev().liabilities));
  protected readonly is = computed(() => incomeStatement(this.entries(), this.period().from, this.period().to));
  protected readonly isPrev = computed(() => incomeStatement(this.entries(), this.prev().from, this.prev().to));
  protected readonly revRows = computed(() => mergeGroups(this.is().revenue, this.isPrev().revenue));
  protected readonly expRows = computed(() => mergeGroups(this.is().expenses, this.isPrev().expenses));
  protected readonly cf = computed(() => cashFlow(this.entries(), this.period().from, this.period().to));
  protected readonly cfPrev = computed(() => cashFlow(this.entries(), this.prev().from, this.prev().to));

  private readonly tb = computed(() => trialBalance(this.entries(), this.period().from, this.period().to));
  protected readonly sumAll = computed(() => sumTrial(this.tb()));
  protected readonly summary = computed(() => {
    const by = new Map<string, ReturnType<typeof trialBalance>>();
    for (const r of this.tb()) by.set(r.code[0], [...(by.get(r.code[0]) ?? []), r]);
    return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([cls, rows]) => ({ cls, sum: sumTrial(rows) }));
  });

  protected name(code: string): string {
    const a = this.data.accounts().find((x) => x.code === code);
    return a ? this.i18n.text(a.name) : '';
  }
  protected pct(cur: number, prev: number): string {
    if (!prev) return '—';
    const v = Math.round(((cur - prev) / Math.abs(prev)) * 100);
    return `${v > 0 ? '+' : ''}${v}%`;
  }
  protected print(el: HTMLElement): void {
    printElement(el, `${this.i18n.t('accounting.st.tab.' + this.tab())} – ${this.client()?.name ?? ''}`);
  }

  protected exportCsv(): void {
    const t = (k: string) => this.i18n.t(k);
    const rows: (string | number)[][] = [];
    const grp = (list: { code: string; cur: number; prev: number }[]) =>
      list.forEach((r) => rows.push([r.code, this.name(r.code), csvAmount(r.cur), csvAmount(r.prev)]));
    rows.push([t('accounting.code'), t('common.name'), t('accounting.st.current'), t('accounting.st.previous')]);
    switch (this.tab()) {
      case 'balance':
        grp(this.assetRows());
        rows.push(['', t('accounting.st.totalAssets'), csvAmount(this.bs().totalAssets), csvAmount(this.bsPrev().totalAssets)]);
        grp(this.liabRows());
        rows.push(['', t('accounting.st.priorResult'), csvAmount(this.bs().priorResult), csvAmount(this.bsPrev().priorResult)]);
        rows.push(['', t('accounting.st.currentResult'), csvAmount(this.bs().currentResult), csvAmount(this.bsPrev().currentResult)]);
        rows.push(['', t('accounting.st.totalEquityLiabilities'), csvAmount(this.bs().totalEquityLiabilities), csvAmount(this.bsPrev().totalEquityLiabilities)]);
        break;
      case 'income':
        grp(this.revRows());
        grp(this.expRows());
        rows.push(['', t('accounting.st.profit'), csvAmount(this.is().profit), csvAmount(this.isPrev().profit)]);
        break;
      case 'cash':
        this.cf().lines.forEach((l, i) =>
          rows.push(['', t('accounting.st.cat.' + CASH_CATEGORIES[i]), csvAmount(l.inflow - l.outflow), csvAmount(this.cfPrev().lines[i].inflow - this.cfPrev().lines[i].outflow)]),
        );
        rows.push(['', t('accounting.st.cashClosing'), csvAmount(this.cf().closing), csvAmount(this.cfPrev().closing)]);
        break;
      default:
        this.summary().forEach((c) => rows.push([c.cls, t('accounting.tb.classes.' + c.cls), csvAmount(c.sum.closeDebit), csvAmount(c.sum.closeCredit)]));
    }
    downloadCsv(`izvjestaj-${this.tab()}-${this.period().to}.csv`, rows);
  }
}
