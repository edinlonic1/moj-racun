import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { profitAndLoss } from '../../core/data/ledger';
import { monthName, today } from '../../core/data/dates';
import { percentOf } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { formatMoney, I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { BarChartComponent } from '../../shared/charts/charts';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, KpiComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { csvAmount, downloadCsv } from '../accounting/export-util';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { vatPeriod } from './tax.logic';

export const CIT_RATE_PCT = 10; // demo corporate income tax rate

@Component({
  selector: 'app-tax-reports-page',
  imports: [...I18N_PIPES, PageHeaderComponent, KpiComponent, NoticeComponent, EmptyStateComponent, IconComponent, BarChartComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'tax.reports.title' | t" [subtitle]="'tax.reports.subtitle' | t" [demo]="true" />
      <div class="mb-4"><app-notice tone="warning">{{ 'common.demoCalcNotice' | t }}</app-notice></div>
      <div class="card mb-4"><div class="card-body pt-4 flex flex-wrap items-end gap-3">
        <app-work-filter [showPeriod]="false" />
        <div><label class="label" for="tr-year">{{ 'tax.reports.year' | t }}</label>
          <select id="tr-year" class="select" (change)="year.set(val($event))">
            @for (y of years; track y) { <option [value]="y" [selected]="y === year()">{{ y }}</option> }
          </select></div>
      </div></div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <app-kpi [label]="'tax.reports.vatYear' | t" [value]="(vatTotal() | money)" icon="percent" tone="warning" [hint]="'tax.reports.vatYearHint' | t" />
        <app-kpi [label]="'tax.reports.payrollTaxes' | t" [value]="(mipTotals().total | money)" icon="users" tone="info" />
        <app-kpi [label]="'tax.reports.profit' | t" [value]="(pnl().profit | money)" icon="trending-up" [tone]="pnl().profit >= 0 ? 'success' : 'danger'" />
        <app-kpi [label]="'tax.reports.cit' | t" [value]="(cit() | money)" icon="landmark" tone="accent" [hint]="'tax.reports.citHint' | t: { rate: citRate }" />
      </div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">{{ 'tax.reports.vatMonthly' | t }}</div>
          <button type="button" class="btn btn-secondary btn-sm" (click)="exportVat()"><app-icon name="download" [size]="14" />{{ 'common.exportCsv' | t }}</button></div>
        <div class="card-body">
          <app-bar-chart [labels]="monthLabels()" [series]="vatSeries()" [height]="220" [fmt]="fmtMoney" [fmtAxis]="fmtCompact" [ariaLabel]="'tax.reports.vatMonthly' | t" />
          <div class="overflow-x-auto mt-3"><table class="table">
            <thead><tr><th>{{ 'common.period' | t }}</th><th class="num">{{ 'tax.vat.outputVat' | t }}</th><th class="num">{{ 'tax.vat.inputVat' | t }}</th><th class="num">{{ 'tax.vat.payable' | t }} / {{ 'tax.vat.refundable' | t }}</th></tr></thead>
            <tbody>
              @for (m of vatMonths(); track m.ym) {
                <tr><td class="capitalize">{{ m.label }}</td><td class="num">{{ m.out | money }}</td><td class="num">{{ m.inp | money }}</td>
                  <td class="num font-medium" [class.text-danger]="m.bal > 0" [class.text-success]="m.bal < 0">{{ m.bal | money }}</td></tr>
              }
            </tbody>
          </table></div>
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">{{ 'tax.reports.mip' | t }}</div>
          <button type="button" class="btn btn-secondary btn-sm" (click)="exportMip()"><app-icon name="download" [size]="14" />{{ 'common.exportCsv' | t }}</button></div>
        @if (mipRows().length) {
          <div class="overflow-x-auto"><table class="table">
            <thead><tr><th>{{ 'common.period' | t }}</th><th class="num">{{ 'payroll.employees.count' | t }}</th><th class="num">{{ 'payroll.gross' | t }}</th><th class="num">{{ 'payroll.empContrib' | t }}</th><th class="num">{{ 'payroll.incomeTax' | t }}</th><th class="num">{{ 'payroll.employerContrib' | t }}</th><th class="num">{{ 'tax.reports.toPay' | t }}</th></tr></thead>
            <tbody>
              @for (r of mipRows(); track r.period) {
                <tr><td class="tabular">{{ r.period }}</td><td class="num">{{ r.n | num }}</td><td class="num">{{ r.gross | money }}</td><td class="num">{{ r.emp | money }}</td><td class="num">{{ r.tax | money }}</td><td class="num">{{ r.employer | money }}</td><td class="num font-medium">{{ r.total | money }}</td></tr>
              }
            </tbody>
            <tfoot><tr class="font-semibold bg-surface-2"><td colspan="2">{{ 'common.total' | t }}</td><td class="num">{{ mipTotals().gross | money }}</td><td class="num">{{ mipTotals().emp | money }}</td><td class="num">{{ mipTotals().tax | money }}</td><td class="num">{{ mipTotals().employer | money }}</td><td class="num">{{ mipTotals().total | money }}</td></tr></tfoot>
          </table></div>
        } @else { <app-empty icon="users" [title]="'tax.reports.noPayroll' | t" /> }
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">{{ 'tax.reports.citTitle' | t }}</div>
          <button type="button" class="btn btn-secondary btn-sm" (click)="exportCit()"><app-icon name="download" [size]="14" />{{ 'common.exportCsv' | t }}</button></div>
        <div class="card-body">
          <dl class="grid grid-cols-2 gap-y-2 text-[13px] max-w-md">
            <dt class="text-muted">{{ 'tax.reports.revenue' | t }}</dt><dd class="text-right tabular">{{ pnl().revenue | money }}</dd>
            <dt class="text-muted">{{ 'tax.reports.expenses' | t }}</dt><dd class="text-right tabular">{{ pnl().expenses | money }}</dd>
            <dt class="font-semibold">{{ 'tax.reports.profit' | t }}</dt><dd class="text-right tabular font-semibold">{{ pnl().profit | money }}</dd>
            <dt class="font-semibold">{{ 'tax.reports.cit' | t }} ({{ citRate }}%)</dt><dd class="text-right tabular font-semibold">{{ cit() | money }}</dd>
          </dl>
          <p class="mt-3 text-xs text-muted">{{ 'tax.reports.citNote' | t }}</p>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxReportsPage {
  private readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);

  protected readonly citRate = CIT_RATE_PCT;
  private readonly y0 = Number(today().slice(0, 4));
  protected readonly years = [String(this.y0), String(this.y0 - 1)];
  protected readonly year = signal(String(this.y0));
  protected readonly fmtMoney = (v: number) => formatMoney(Math.round(v), this.i18n.lang());
  protected readonly fmtCompact = (v: number) => formatMoney(Math.round(v), this.i18n.lang(), 'BAM', true);

  protected readonly vatMonths = computed(() => {
    const cid = this.ctx.single();
    const lang = this.i18n.lang();
    return Array.from({ length: 12 }, (_, i) => {
      const ym = `${this.year()}-${String(i + 1).padStart(2, '0')}`;
      const p = vatPeriod(cid, ym, this.data.invoices(), this.data.partners(), this.data.journalEntries());
      return { ym, label: monthName(ym, lang), out: p.outputVat, inp: p.inputVat, bal: p.balance };
    });
  });
  protected readonly monthLabels = computed(() => this.vatMonths().map((m) => monthName(m.ym, this.i18n.lang(), true)));
  protected readonly vatSeries = computed(() => [
    { name: this.i18n.t('tax.vat.outputVat'), values: this.vatMonths().map((m) => m.out) },
    { name: this.i18n.t('tax.vat.inputVat'), values: this.vatMonths().map((m) => m.inp) },
  ]);
  protected readonly vatTotal = computed(() => this.vatMonths().reduce((s, m) => s + m.bal, 0));

  protected readonly mipRows = computed(() =>
    this.data
      .payrollRuns()
      .filter((r) => r.clientId === this.ctx.single() && r.period.startsWith(this.year()) && r.lines.length > 0)
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((r) => {
        const sum = (f: (l: (typeof r.lines)[number]) => number) => r.lines.reduce((s, l) => s + f(l), 0);
        const emp = sum((l) => l.pensionEmployee + l.healthEmployee + l.unemploymentEmployee);
        const tax = sum((l) => l.incomeTax);
        const employer = sum((l) => l.employerContributions);
        return { period: r.period, n: r.lines.length, gross: sum((l) => l.gross), emp, tax, employer, total: emp + tax + employer };
      }),
  );
  protected readonly mipTotals = computed(() =>
    this.mipRows().reduce(
      (a, r) => ({ gross: a.gross + r.gross, emp: a.emp + r.emp, tax: a.tax + r.tax, employer: a.employer + r.employer, total: a.total + r.total }),
      { gross: 0, emp: 0, tax: 0, employer: 0, total: 0 },
    ),
  );
  protected readonly pnl = computed(() =>
    profitAndLoss(
      this.data.journalEntries().filter((e) => e.clientId === this.ctx.single()),
      `${this.year()}-01-01`,
      `${this.year()}-12-31`,
    ),
  );
  protected readonly cit = computed(() => percentOf(Math.max(0, this.pnl().profit), CIT_RATE_PCT));

  protected val(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }
  private name(): string {
    return `${this.data.client(this.ctx.single())?.jib ?? 'client'}-${this.year()}`;
  }
  protected exportVat(): void {
    downloadCsv(`pdv-${this.name()}.csv`, [
      ['period', 'output_vat', 'input_vat', 'balance'],
      ...this.vatMonths().map((m) => [m.ym, csvAmount(m.out), csvAmount(m.inp), csvAmount(m.bal)]),
    ]);
    this.toast.success('tax.vat.toast.exported');
  }
  protected exportMip(): void {
    downloadCsv(`mip1023-${this.name()}.csv`, [
      ['period', 'employees', 'gross', 'employee_contributions', 'income_tax', 'employer_contributions', 'total'],
      ...this.mipRows().map((r) => [r.period, r.n, csvAmount(r.gross), csvAmount(r.emp), csvAmount(r.tax), csvAmount(r.employer), csvAmount(r.total)]),
    ]);
    this.toast.success('tax.vat.toast.exported');
  }
  protected exportCit(): void {
    const p = this.pnl();
    downloadCsv(`cit-${this.name()}.csv`, [
      ['revenue', 'expenses', 'profit', `cit_${CIT_RATE_PCT}pct`],
      [csvAmount(p.revenue), csvAmount(p.expenses), csvAmount(p.profit), csvAmount(this.cit())],
    ]);
    this.toast.success('tax.vat.toast.exported');
  }
}
