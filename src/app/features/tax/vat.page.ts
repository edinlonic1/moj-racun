import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { Scale } from 'lucide';
import { IconComponent, registerIcons } from '../../shared/ui/icon';

registerIcons({ Scale });
import { EmptyStateComponent, KpiComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { csvAmount, downloadCsv, printElement } from '../accounting/export-util';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { TaxService, downloadText } from './tax.service';
import { VatRow, deadlineStatus, defaultVatPeriod, vatDueDate, vatFormFields, vatPeriod, vatWarnings, vatXml } from './tax.logic';
import { monthName } from '../../core/data/dates';

type Tab = 'output' | 'input' | 'form';

@Component({
  selector: 'app-vat-page',
  imports: [...I18N_PIPES, PageHeaderComponent, KpiComponent, NoticeComponent, EmptyStateComponent, IconComponent, StatusBadgeComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'tax.vat.title' | t" [subtitle]="'tax.vat.subtitle' | t" [demo]="true">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><app-icon name="file-spreadsheet" [size]="15" />{{ 'common.exportCsv' | t }}</button>
        <button type="button" class="btn btn-secondary" (click)="exportXml()"><app-icon name="file-output" [size]="15" />{{ 'tax.vat.exportXml' | t }}</button>
      </app-page-header>

      <div class="mb-4"><app-notice tone="warning">{{ 'tax.vat.legalNotice' | t }}</app-notice></div>

      <div class="card mb-4"><div class="card-body pt-4 flex flex-wrap items-end gap-3">
        <app-work-filter [showPeriod]="false" />
        <div>
          <label class="label" for="vat-period">{{ 'tax.vat.period' | t }}</label>
          <input id="vat-period" type="month" class="input" [value]="period()" (change)="setPeriod($event)" />
        </div>
        <div class="ml-auto flex items-center gap-2 text-[13px]">
          <span class="text-muted">{{ 'tax.vat.dueDate' | t }}: <span class="tabular font-medium text-fg">{{ due() | date }}</span></span>
          <app-status domain="deadline" [value]="status()" />
        </div>
      </div></div>

      @if (!client()) {
        <div class="card"><app-empty icon="percent" [title]="'common.noData' | t" /></div>
      } @else {
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <app-kpi [label]="'tax.vat.outputVat' | t" [value]="(calc().outputVat | money)" icon="arrow-up-right" tone="warning" [hint]="calc().output.length + ' ' + ('tax.vat.invoices' | t)" />
          <app-kpi [label]="'tax.vat.inputVat' | t" [value]="(calc().inputVat | money)" icon="arrow-down-left" tone="info" [hint]="calc().input.length + ' ' + ('tax.vat.invoices' | t)" />
          <app-kpi [label]="(calc().balance >= 0 ? 'tax.vat.payable' : 'tax.vat.refundable') | t" [value]="(abs(calc().balance) | money)" icon="scale" [tone]="calc().balance >= 0 ? 'danger' : 'success'" />
          <app-kpi [label]="'tax.vat.ledgerCheck' | t" [value]="(ledgerOk() ? ('tax.vat.matches' | t) : ('tax.vat.differs' | t))" icon="shield-check" [tone]="ledgerOk() ? 'success' : 'warning'" [hint]="'4700: ' + (fmt(calc().ledgerOutput)) + ' · 2700: ' + fmt(calc().ledgerInput)" />
        </div>

        @if (warnings().length) {
          <div class="card mb-4">
            <div class="card-header"><div class="card-title">{{ 'tax.vat.validation' | t }}</div></div>
            <ul class="divide-y divide-line">
              @for (w of warnings(); track w.code) {
                <li class="flex items-start gap-3 px-4 py-2.5 text-[13px]">
                  <app-icon [name]="w.blocking ? 'x-circle' : 'circle-alert'" [size]="16" [class]="w.blocking ? 'text-danger mt-0.5' : 'text-warning mt-0.5'" />
                  <span>{{ 'tax.vat.warn.' + w.code | t: { n: w.count } }}</span>
                  <span class="ml-auto badge" [class]="w.blocking ? 'badge-danger' : 'badge-warning'">{{ (w.blocking ? 'tax.vat.blocking' : 'tax.vat.advisory') | t }}</span>
                </li>
              }
            </ul>
          </div>
        } @else {
          <div class="mb-4"><app-notice tone="success">{{ 'tax.vat.noWarnings' | t }}</app-notice></div>
        }

        <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div class="tabs">
            @for (t of tabs; track t) {
              <button type="button" class="tab" [class.active]="tab() === t" (click)="tab.set(t)">{{ 'tax.vat.tab.' + t | t }}</button>
            }
          </div>
          <div class="flex gap-2">
            @if (status() === 'pending' || status() === 'overdue') {
              <button type="button" class="btn btn-secondary" (click)="prepare()"><app-icon name="check" [size]="15" />{{ 'tax.vat.markPrepared' | t }}</button>
            }
            @if (status() !== 'submitted') {
              <button type="button" class="btn btn-primary" [disabled]="blocking()" [attr.title]="blocking() ? ('tax.vat.blockedHint' | t) : null" (click)="submit()"><app-icon name="send" [size]="15" />{{ 'tax.vat.markSubmitted' | t }}</button>
            } @else {
              <button type="button" class="btn btn-secondary" (click)="reopen()"><app-icon name="rotate-ccw" [size]="15" />{{ 'tax.vat.reopen' | t }}</button>
            }
          </div>
        </div>

        @if (tab() !== 'form') {
          <div class="card">
            <div class="overflow-x-auto">
              <table class="table">
                <thead><tr>
                  <th>{{ 'tax.vat.invoiceNo' | t }}</th><th>{{ 'tax.vat.partner' | t }}</th><th>{{ 'common.date' | t }}</th>
                  <th class="num">{{ 'tax.vat.base' | t }}</th><th>{{ 'tax.vat.rates' | t }}</th><th class="num">{{ 'tax.vat.vat' | t }}</th><th>{{ 'tax.vat.booking' | t }}</th>
                </tr></thead>
                <tbody>
                  @for (r of rows(); track r.invoiceId) {
                    <tr>
                      <td class="tabular font-medium">{{ r.number }}</td>
                      <td>{{ r.partner }}
                        @if (tab() === 'input' && !jibOk(r)) { <span class="badge badge-warning ml-1">{{ 'tax.vat.noJib' | t }}</span> }
                      </td>
                      <td class="tabular whitespace-nowrap">{{ r.date | date }}</td>
                      <td class="num">{{ r.base | money }}</td>
                      <td class="text-muted text-xs">@for (k of rates(r); track k) { <span class="mr-2 tabular">{{ k }}%: {{ r.byRate[k].vat | money }}</span> }</td>
                      <td class="num font-medium">{{ r.vat | money }}</td>
                      <td><span class="badge" [class]="r.booking === 'ok' ? 'badge-success' : r.booking === 'late' ? 'badge-warning' : 'badge-danger'">{{ 'tax.vat.bk.' + r.booking | t }}</span></td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="font-semibold bg-surface-2">
                    <td colspan="3">{{ 'common.total' | t }}</td>
                    <td class="num">{{ (tab() === 'output' ? calc().outputBase : calc().inputBase) | money }}</td><td></td>
                    <td class="num">{{ (tab() === 'output' ? calc().outputVat : calc().inputVat) | money }}</td><td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
            @if (rows().length === 0) { <app-empty icon="receipt" [title]="'tax.vat.noInvoices' | t" /> }
          </div>
        } @else {
          <div class="flex justify-end mb-2"><button type="button" class="btn btn-secondary btn-sm" (click)="print(sheet)"><app-icon name="printer" [size]="14" />{{ 'common.print' | t }}</button></div>
          <div #sheet class="card max-w-3xl mx-auto">
            <div class="card-body pt-4 text-[13px]">
              <div class="flex items-start justify-between border-b border-line pb-3 mb-3">
                <div>
                  <div class="text-[11px] uppercase tracking-wide text-muted">{{ 'tax.vat.formTitle' | t }}</div>
                  <div class="text-lg font-semibold">{{ 'tax.vat.formName' | t }}</div>
                  <div class="text-muted">{{ monthLabel() }}</div>
                </div>
                <span class="badge badge-demo">DEMO</span>
              </div>
              <dl class="grid grid-cols-2 gap-x-6 gap-y-1 mb-4">
                <dt class="text-muted">{{ 'tax.vat.taxpayer' | t }}</dt><dd class="font-medium">{{ client()!.name }}</dd>
                <dt class="text-muted">JIB</dt><dd class="tabular">{{ client()!.jib }}</dd>
                <dt class="text-muted">{{ 'tax.vat.vatNo' | t }}</dt><dd class="tabular">{{ client()!.vatNumber ?? '—' }}</dd>
              </dl>
              <table class="table">
                <thead><tr><th class="w-16">{{ 'tax.vat.field' | t }}</th><th>{{ 'common.description' | t }}</th><th class="num">{{ 'common.amount' | t }}</th></tr></thead>
                <tbody>
                  @for (f of form(); track f.no) {
                    <tr [class.bg-surface-2]="f.strong" [class.font-semibold]="f.strong">
                      <td class="tabular">{{ f.no }}</td><td>{{ 'tax.vat.form.' + f.key | t }}</td><td class="num">{{ f.amount | money }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <p class="mt-3 text-xs text-muted">{{ 'tax.vat.formFoot' | t }}</p>
            </div>
          </div>
        }
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VatPage {
  private readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  private readonly svc = inject(TaxService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly tabs: Tab[] = ['output', 'input', 'form'];
  protected readonly tab = signal<Tab>('output');
  protected readonly period = signal(defaultVatPeriod());
  protected readonly client = computed(() => this.data.client(this.ctx.single()));
  protected readonly due = computed(() => vatDueDate(this.period()));
  protected readonly calc = computed(() =>
    vatPeriod(this.ctx.single(), this.period(), this.data.invoices(), this.data.partners(), this.data.journalEntries()),
  );
  protected readonly warnings = computed(() => {
    const c = this.client();
    return c ? vatWarnings(c, this.calc(), this.data.journalEntries(), c.id, this.period()) : [];
  });
  protected readonly blocking = computed(() => this.warnings().some((w) => w.blocking));
  protected readonly ledgerOk = computed(
    () => this.calc().ledgerOutput === this.calc().outputVat && this.calc().ledgerInput === this.calc().inputVat,
  );
  protected readonly form = computed(() => vatFormFields(this.calc()));
  protected readonly rows = computed(() => (this.tab() === 'output' ? this.calc().output : this.calc().input));
  private readonly deadline = computed(() =>
    this.data.taxDeadlines().find((d) => d.clientId === this.ctx.single() && d.type === 'pdv_return' && d.period === this.period()),
  );
  protected readonly status = computed(() => {
    const d = this.deadline();
    return d ? deadlineStatus(d) : deadlineStatus({ status: 'pending', dueDate: this.due() });
  });
  protected readonly monthLabel = computed(
    () => `${monthName(this.period(), this.i18n.lang())} ${this.period().slice(0, 4)}`,
  );

  protected abs = Math.abs;
  protected fmt(c: number): string {
    return (c / 100).toFixed(2);
  }
  protected jibOk(r: VatRow): boolean {
    return r.partnerJib.replace(/\D/g, '').length === 13;
  }
  protected rates(r: VatRow): number[] {
    return Object.keys(r.byRate).map(Number).sort((a, b) => b - a);
  }
  protected setPeriod(e: Event): void {
    const v = (e.target as HTMLInputElement).value;
    if (/^\d{4}-\d{2}$/.test(v)) this.period.set(v);
  }

  private responsible(): string {
    return this.deadline()?.responsibleId ?? this.client()?.accountantId ?? '';
  }
  protected prepare(): void {
    this.svc.setVatStatus(this.ctx.single(), this.period(), this.responsible(), 'in_progress');
    this.toast.success('tax.vat.toast.prepared');
  }
  protected async submit(): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'tax.vat.confirmSubmitTitle',
      messageKey: 'tax.vat.confirmSubmit',
      params: { period: this.period() },
    });
    if (!ok) return;
    this.svc.setVatStatus(this.ctx.single(), this.period(), this.responsible(), 'submitted');
    this.toast.success('tax.vat.toast.submitted');
    this.toast.info('tax.vat.toast.notConnected');
  }
  protected reopen(): void {
    this.svc.setVatStatus(this.ctx.single(), this.period(), this.responsible(), 'in_progress');
    this.toast.info('tax.vat.toast.reopened');
  }
  protected exportCsv(): void {
    const c = this.calc();
    const line = (kind: string, r: VatRow) => [kind, r.number, r.partner, r.date, csvAmount(r.base), csvAmount(r.vat)];
    downloadCsv(`pdv-${this.client()?.jib ?? ''}-${this.period()}.csv`, [
      ['type', 'invoice', 'partner', 'date', 'base', 'vat'],
      ...c.output.map((r) => line('output', r)),
      ...c.input.map((r) => line('input', r)),
      [],
      ...this.form().map((f) => [f.no, this.i18n.t('tax.vat.form.' + f.key), csvAmount(f.amount)]),
    ]);
    this.toast.success('tax.vat.toast.exported');
  }
  protected exportXml(): void {
    const c = this.client();
    if (!c) return;
    downloadText(`pdv-${c.jib}-${this.period()}.xml`, vatXml(c, this.period(), this.calc()), 'application/xml');
    this.toast.warning('tax.vat.toast.xmlDemo');
  }
  protected print(el: HTMLElement): void {
    printElement(el, this.i18n.t('tax.vat.formName'));
  }
}
