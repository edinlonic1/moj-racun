import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { monthName, today } from '../../core/data/dates';
import { PayrollLine, PayrollRun } from '../../core/data/models';
import { PAYROLL_PARAMS } from '../../core/data/payroll';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { DrawerComponent, EmptyStateComponent, KpiComponent, ModalComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { csvAmount, downloadCsv, printElement } from '../accounting/export-util';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { runTotals } from './payroll.logic';
import { PayrollService } from './payroll.service';

@Component({
  selector: 'app-payroll-runs-page',
  imports: [...I18N_PIPES, PageHeaderComponent, KpiComponent, NoticeComponent, EmptyStateComponent, DrawerComponent, ModalComponent, IconComponent, StatusBadgeComponent, PaginationComponent, SortHeaderComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'payroll.runs.title' | t" [subtitle]="'payroll.runs.subtitle' | t" [demo]="true">
        <button type="button" class="btn btn-primary" (click)="newOpen.set(true)"><app-icon name="plus" [size]="15" />{{ 'payroll.runs.new' | t }}</button>
      </app-page-header>

      <div class="card mb-4"><div class="card-body pt-4"><app-work-filter [showPeriod]="false" /></div></div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">{{ 'payroll.params.title' | t }}</div></div>
        <div class="card-body">
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-[13px]">
            @for (p of params; track p.key) {
              <div class="rounded-lg bg-surface-2 px-3 py-2"><div class="text-xs text-muted">{{ 'payroll.params.' + p.key | t }}</div><div class="font-semibold tabular">{{ p.money ? (p.value | money) : (p.value | num: 1) + '%' }}</div></div>
            }
          </div>
          <div class="mt-3"><app-notice tone="warning">{{ 'payroll.params.notice' | t }}</app-notice></div>
        </div>
      </div>

      <div class="card">
        <div class="overflow-x-auto"><table class="table">
          <thead><tr>
            <th><app-sort-header key="period" [table]="table">{{ 'common.period' | t }}</app-sort-header></th>
            <th>{{ 'common.status' | t }}</th>
            <th class="num">{{ 'payroll.employees.count' | t }}</th>
            <th class="num"><app-sort-header key="gross" [table]="table">{{ 'payroll.gross' | t }}</app-sort-header></th>
            <th class="num"><app-sort-header key="net" [table]="table">{{ 'payroll.net' | t }}</app-sort-header></th>
            <th class="num">{{ 'payroll.totalCost' | t }}</th>
          </tr></thead>
          <tbody>
            @for (r of table.rows(); track r.id) {
              <tr class="cursor-pointer" tabindex="0" (click)="selectedId.set(r.id)" (keydown.enter)="selectedId.set(r.id)">
                <td class="font-medium capitalize">{{ label(r.period) }}</td>
                <td><app-status domain="payroll" [value]="r.status" /></td>
                <td class="num">{{ r.lines.length | num }}</td>
                <td class="num">{{ total(r).gross | money }}</td>
                <td class="num">{{ total(r).net | money }}</td>
                <td class="num">{{ total(r).cost | money }}</td>
              </tr>
            }
          </tbody>
        </table></div>
        @if (table.total() === 0) {
          <app-empty icon="calculator" [title]="'payroll.runs.empty' | t" [message]="'payroll.runs.emptyHint' | t"><button type="button" class="btn btn-primary" (click)="newOpen.set(true)">{{ 'payroll.runs.new' | t }}</button></app-empty>
        }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-modal [(open)]="newOpen" size="sm" [title]="'payroll.runs.new' | t" [subtitle]="clientName()">
        <label class="label" for="nr-period">{{ 'common.period' | t }}</label>
        <input id="nr-period" type="month" class="input" [value]="newPeriod()" (change)="newPeriod.set(val($event))" />
        <p class="mt-2 text-xs text-muted">{{ 'payroll.runs.newHint' | t: { n: activeEmployees() } }}</p>
        @if (newError()) { <div class="field-error mt-2">{{ newError() | t }}</div> }
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="newOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="create()">{{ 'common.create' | t }}</button>
        </div>
      </app-modal>

      <app-drawer [open]="!!run()" (openChange)="selectedId.set(null)" [width]="1040" [title]="run() ? ('payroll.runs.detail' | t) + ' – ' + label(run()!.period) : ''" [subtitle]="clientName()">
        @if (run(); as r) {
          <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
            <app-status domain="payroll" [value]="r.status" />
            <div class="flex flex-wrap gap-2">
              @if (r.status === 'draft' || r.status === 'calculated') {
                <button type="button" class="btn btn-secondary" (click)="calculate(r)"><app-icon name="calculator" [size]="15" />{{ 'payroll.runs.calculate' | t }}</button>
              }
              @if (r.status === 'calculated') {
                <button type="button" class="btn btn-primary" [disabled]="!canApprove()" [attr.title]="canApprove() ? null : ('payroll.runs.noRight' | t)" (click)="approve(r)"><app-icon name="check" [size]="15" />{{ 'payroll.runs.approve' | t }}</button>
              }
              @if (r.status === 'approved') {
                <button type="button" class="btn btn-primary" [disabled]="!canApprove()" [attr.title]="canApprove() ? null : ('payroll.runs.noRight' | t)" (click)="pay(r)"><app-icon name="banknote" [size]="15" />{{ 'payroll.runs.markPaid' | t }}</button>
              }
              <button type="button" class="btn btn-secondary" [disabled]="!r.lines.length" (click)="exportCsv(r)"><app-icon name="download" [size]="15" />{{ 'common.exportCsv' | t }}</button>
            </div>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <app-kpi [label]="'payroll.gross' | t" [value]="(runSum().gross | money)" icon="banknote" />
            <app-kpi [label]="'payroll.net' | t" [value]="(runSum().net | money)" icon="wallet" tone="success" />
            <app-kpi [label]="'payroll.taxesContrib' | t" [value]="((runSum().employeeContributions + runSum().incomeTax + runSum().employer) | money)" icon="landmark" tone="warning" />
            <app-kpi [label]="'payroll.totalCost' | t" [value]="(runSum().cost | money)" icon="scale" tone="neutral" />
          </div>

          @if (r.status === 'draft') {
            <app-notice tone="info">{{ 'payroll.runs.draftHint' | t }}</app-notice>
          } @else {
            <div class="card overflow-x-auto"><table class="table">
              <thead><tr>
                <th>{{ 'common.employee' | t }}</th><th class="num">{{ 'payroll.gross' | t }}</th><th class="num">{{ 'payroll.pension' | t }}</th><th class="num">{{ 'payroll.health' | t }}</th><th class="num">{{ 'payroll.unemployment' | t }}</th>
                <th class="num">{{ 'payroll.allowance' | t }}</th><th class="num">{{ 'payroll.taxBase' | t }}</th><th class="num">{{ 'payroll.incomeTax' | t }}</th><th class="num">{{ 'payroll.net' | t }}</th><th class="num">{{ 'payroll.employerContrib' | t }}</th><th></th>
              </tr></thead>
              <tbody>
                @for (l of r.lines; track l.employeeId) {
                  <tr>
                    <td class="font-medium whitespace-nowrap">{{ empName(l.employeeId) }}</td>
                    <td class="num">{{ l.gross | money }}</td><td class="num">{{ l.pensionEmployee | money }}</td><td class="num">{{ l.healthEmployee | money }}</td><td class="num">{{ l.unemploymentEmployee | money }}</td>
                    <td class="num">{{ l.personalAllowance | money }}</td><td class="num">{{ l.taxBase | money }}</td><td class="num">{{ l.incomeTax | money }}</td>
                    <td class="num font-semibold">{{ l.net | money }}</td><td class="num">{{ l.employerContributions | money }}</td>
                    <td><button type="button" class="btn btn-ghost btn-sm" (click)="slip.set(l)"><app-icon name="file-text" [size]="14" />{{ 'payroll.payslip' | t }}</button></td>
                  </tr>
                }
              </tbody>
              <tfoot><tr class="font-semibold bg-surface-2">
                <td>{{ 'common.total' | t }}</td><td class="num">{{ runSum().gross | money }}</td><td colspan="3" class="num">{{ runSum().employeeContributions | money }}</td>
                <td></td><td class="num">{{ runSum().taxBase | money }}</td><td class="num">{{ runSum().incomeTax | money }}</td><td class="num">{{ runSum().net | money }}</td><td class="num">{{ runSum().employer | money }}</td><td></td>
              </tr></tfoot>
            </table></div>
            @if (r.status === 'paid') { <p class="mt-3 text-xs text-muted">{{ 'payroll.runs.postedHint' | t }}</p> }
          }
        }
      </app-drawer>

      <app-modal [open]="!!slip()" (openChange)="slip.set(null)" size="md" [title]="'payroll.payslip' | t">
        @if (slip(); as l) {
          <div #sheet class="rounded-lg border border-line p-5 text-[13px] bg-surface">
            <div class="flex items-start justify-between border-b border-line pb-3">
              <div><div class="font-semibold text-[15px]">{{ client()?.name }}</div><div class="text-muted text-xs">JIB {{ client()?.jib }} · {{ client()?.address }}, {{ client()?.city }}</div></div>
              <div class="text-right"><div class="text-[11px] uppercase tracking-wide text-muted">{{ 'payroll.payslip' | t }}</div><div class="font-semibold capitalize">{{ label(run()?.period ?? '') }}</div></div>
            </div>
            <div class="py-3 grid grid-cols-2 gap-1"><span class="text-muted">{{ 'common.employee' | t }}</span><span class="font-medium">{{ empName(l.employeeId) }}</span>
              <span class="text-muted">{{ 'payroll.employees.position' | t }}</span><span>{{ empPosition(l.employeeId) }}</span></div>
            <table class="table">
              <tbody>
                <tr class="font-semibold"><td>{{ 'payroll.gross' | t }}</td><td class="num">{{ l.gross | money }}</td></tr>
                <tr><td>{{ 'payroll.pension' | t }} ({{ params[0].value | num: 1 }}%)</td><td class="num">− {{ l.pensionEmployee | money }}</td></tr>
                <tr><td>{{ 'payroll.health' | t }} ({{ params[1].value | num: 1 }}%)</td><td class="num">− {{ l.healthEmployee | money }}</td></tr>
                <tr><td>{{ 'payroll.unemployment' | t }} ({{ params[2].value | num: 1 }}%)</td><td class="num">− {{ l.unemploymentEmployee | money }}</td></tr>
                <tr class="text-muted"><td>{{ 'payroll.allowance' | t }}</td><td class="num">{{ l.personalAllowance | money }}</td></tr>
                <tr class="text-muted"><td>{{ 'payroll.taxBase' | t }}</td><td class="num">{{ l.taxBase | money }}</td></tr>
                <tr><td>{{ 'payroll.incomeTax' | t }} ({{ params[3].value | num: 0 }}%)</td><td class="num">− {{ l.incomeTax | money }}</td></tr>
                <tr class="font-bold bg-surface-3"><td>{{ 'payroll.net' | t }}</td><td class="num">{{ l.net | money }}</td></tr>
                <tr class="text-muted"><td>{{ 'payroll.employerContrib' | t }}</td><td class="num">{{ l.employerContributions | money }}</td></tr>
              </tbody>
            </table>
            <p class="mt-3 text-[11px] text-muted">{{ 'payroll.params.notice' | t }}</p>
          </div>
        }
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="slip.set(null)">{{ 'common.close' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="print()"><app-icon name="printer" [size]="15" />{{ 'common.print' | t }}</button>
        </div>
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollRunsPage {
  private readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  private readonly svc = inject(PayrollService);
  private readonly session = inject(SessionService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly params = [
    { key: 'pension', value: PAYROLL_PARAMS.pensionEmployeePct },
    { key: 'health', value: PAYROLL_PARAMS.healthEmployeePct },
    { key: 'unemployment', value: PAYROLL_PARAMS.unemploymentEmployeePct },
    { key: 'incomeTax', value: PAYROLL_PARAMS.incomeTaxPct },
    { key: 'allowance', value: PAYROLL_PARAMS.personalAllowance, money: true },
    { key: 'employer', value: PAYROLL_PARAMS.employerContributionsPct },
  ];
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly newOpen = signal(false);
  protected readonly newPeriod = signal(today().slice(0, 7));
  protected readonly newError = signal('');
  protected readonly slip = signal<PayrollLine | null>(null);
  protected readonly client = computed(() => this.data.client(this.ctx.single()));
  protected readonly clientName = computed(() => this.client()?.name ?? '');
  protected readonly canApprove = computed(() => this.session.allowed('payroll.approve'));
  protected readonly activeEmployees = computed(
    () => this.data.clientEmployees().filter((e) => e.clientId === this.ctx.single() && e.active).length,
  );

  private readonly runs = computed(() => this.data.payrollRuns().filter((r) => r.clientId === this.ctx.single()));
  protected readonly table = createTable(this.runs, {
    sort: { period: (r) => r.period, gross: (r) => runTotals(r.lines).gross, net: (r) => runTotals(r.lines).net },
    initialSort: ['period', 'desc'],
    pageSize: 12,
  });
  protected readonly run = computed(() => this.runs().find((r) => r.id === this.selectedId()) ?? null);
  protected readonly runSum = computed(() => runTotals(this.run()?.lines ?? []));

  protected total(r: PayrollRun) {
    return runTotals(r.lines);
  }
  protected label(period: string): string {
    return period ? `${monthName(period, this.i18n.lang())} ${period.slice(0, 4)}` : '';
  }
  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected empName(id: string): string {
    return this.data.clientEmployees().find((e) => e.id === id)?.name ?? '—';
  }
  protected empPosition(id: string): string {
    return this.data.clientEmployees().find((e) => e.id === id)?.position ?? '';
  }

  protected create(): void {
    if (!/^\d{4}-\d{2}$/.test(this.newPeriod())) return void this.newError.set('common.required');
    const run = this.svc.createRun(this.ctx.single(), this.newPeriod());
    if (!run) return void this.newError.set('payroll.runs.exists');
    this.newError.set('');
    this.newOpen.set(false);
    this.selectedId.set(run.id);
    this.toast.success('payroll.runs.toastCreated');
  }
  protected calculate(r: PayrollRun): void {
    const n = this.svc.calculate(r.id);
    if (n) this.toast.success('payroll.runs.toastCalculated', { n });
    else this.toast.warning('payroll.runs.noEmployees');
  }
  protected async approve(r: PayrollRun): Promise<void> {
    const ok = await this.confirm.ask({ titleKey: 'payroll.runs.approve', messageKey: 'payroll.runs.approveConfirm', params: { period: this.label(r.period) } });
    if (ok && this.svc.approve(r.id)) this.toast.success('payroll.runs.toastApproved');
  }
  protected async pay(r: PayrollRun): Promise<void> {
    const ok = await this.confirm.ask({ titleKey: 'payroll.runs.markPaid', messageKey: 'payroll.runs.payConfirm', params: { period: this.label(r.period) } });
    if (ok && this.svc.markPaid(r.id)) this.toast.success('payroll.runs.toastPaid');
  }
  protected exportCsv(r: PayrollRun): void {
    downloadCsv(`payroll-${this.client()?.jib ?? ''}-${r.period}.csv`, [
      ['employee', 'gross', 'pension', 'health', 'unemployment', 'allowance', 'tax_base', 'income_tax', 'net', 'employer_contributions'],
      ...r.lines.map((l) => [this.empName(l.employeeId), l.gross, l.pensionEmployee, l.healthEmployee, l.unemploymentEmployee, l.personalAllowance, l.taxBase, l.incomeTax, l.net, l.employerContributions].map((v, i) => (i === 0 ? v : csvAmount(Number(v))))),
    ]);
  }
  protected print(): void {
    const el = this.sheet()?.nativeElement;
    if (el) printElement(el, this.i18n.t('payroll.payslip'));
  }
}
