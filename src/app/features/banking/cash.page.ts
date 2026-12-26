import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { today } from '../../core/data/dates';
import { parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, KpiComponent, ModalComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { PaginationComponent, createTable } from '../../shared/ui/table';
import { AccountPickerComponent } from '../accounting/account-picker';
import { printElement } from '../accounting/export-util';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { BankingService } from './banking.service';

@Component({
  selector: 'app-cash-page',
  imports: [
    ...I18N_PIPES,
    ReactiveFormsModule,
    PageHeaderComponent,
    KpiComponent,
    EmptyStateComponent,
    ModalComponent,
    IconComponent,
    PaginationComponent,
    WorkFilterComponent,
    AccountPickerComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'banking.cash.title' | t" [subtitle]="'banking.cash.subtitle' | t">
        <button type="button" class="btn btn-secondary" (click)="reportOpen.set(true)"><app-icon name="printer" [size]="15" />{{ 'banking.cash.dailyReport' | t }}</button>
        <button type="button" class="btn btn-primary" (click)="openAdd()"><app-icon name="plus" [size]="15" />{{ 'banking.cash.add' | t }}</button>
      </app-page-header>
      <div class="card mb-4"><div class="card-body pt-4"><app-work-filter /></div></div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <app-kpi [label]="'banking.cash.balance' | t" [value]="(balanceNow() | money)" icon="wallet" tone="accent" />
        <app-kpi [label]="'banking.cash.receipts' | t" [value]="(totals().receipts | money)" icon="arrow-down-left" tone="success" />
        <app-kpi [label]="'banking.cash.payouts' | t" [value]="(totals().payouts | money)" icon="arrow-up-right" tone="danger" />
      </div>

      <div class="card">
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th>{{ 'common.date' | t }}</th>
                <th>{{ 'banking.cash.number' | t }}</th>
                <th>{{ 'common.description' | t }}</th>
                <th class="num">{{ 'banking.cash.receipt' | t }}</th>
                <th class="num">{{ 'banking.cash.payout' | t }}</th>
                <th class="num">{{ 'common.balance' | t }}</th>
              </tr>
            </thead>
            <tbody>
              <tr class="bg-surface-2 font-medium">
                <td colspan="5">{{ 'accounting.opening' | t }}</td>
                <td class="num">{{ opening() | money }}</td>
              </tr>
              @for (r of table.rows(); track r.e.id) {
                <tr>
                  <td class="tabular whitespace-nowrap">{{ r.e.date | date }}</td>
                  <td class="tabular">{{ r.e.number }}</td>
                  <td>{{ r.e.description }}</td>
                  <td class="num text-success">{{ r.e.amount > 0 ? (r.e.amount | money) : '' }}</td>
                  <td class="num text-danger">{{ r.e.amount < 0 ? (-r.e.amount | money) : '' }}</td>
                  <td class="num font-medium" [class.text-danger]="r.balance < 0">{{ r.balance | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (table.total() === 0) {
          <app-empty icon="wallet" [title]="'banking.cash.empty' | t" [message]="'banking.cash.emptyHint' | t" />
        }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-modal [(open)]="addOpen" size="md" [title]="'banking.cash.add' | t" [subtitle]="'banking.cash.addHint' | t">
        <form [formGroup]="form" class="grid grid-cols-2 gap-3" (ngSubmit)="save()">
          <div>
            <label class="label" for="cf-type">{{ 'common.type' | t }}</label>
            <select id="cf-type" class="select" formControlName="type" (change)="onType()">
              <option value="receipt">{{ 'banking.cash.receipt' | t }}</option>
              <option value="payout">{{ 'banking.cash.payout' | t }}</option>
            </select>
          </div>
          <div>
            <label class="label" for="cf-date">{{ 'common.date' | t }}</label>
            <input id="cf-date" type="date" class="input" formControlName="date" />
          </div>
          <div class="col-span-2">
            <label class="label" for="cf-desc">{{ 'common.description' | t }}</label>
            <input id="cf-desc" class="input" formControlName="description" [class.invalid]="submitted() && form.controls.description.invalid" />
            @if (submitted() && form.controls.description.invalid) {
              <div class="field-error">{{ 'common.required' | t }}</div>
            }
          </div>
          <div>
            <label class="label" for="cf-amount">{{ 'common.amount' | t }}</label>
            <input id="cf-amount" class="input text-right tabular" inputmode="decimal" formControlName="amount" placeholder="0,00" [class.invalid]="submitted() && amountError()" />
            @if (submitted() && amountError()) {
              <div class="field-error">{{ 'banking.cash.err.' + amountError() | t }}</div>
            }
          </div>
          <div>
            <label class="label">{{ 'banking.cash.counterAccount' | t }}</label>
            <app-account-picker [value]="form.controls.counterAccount.value" (valueChange)="form.controls.counterAccount.setValue($event)" [invalid]="submitted() && !form.controls.counterAccount.value" />
          </div>
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="addOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="save()">{{ 'common.save' | t }}</button>
        </div>
      </app-modal>

      <app-modal [(open)]="reportOpen" size="md" [title]="'banking.cash.dailyReport' | t">
        <div class="mb-3 max-w-48">
          <label class="label" for="cr-date">{{ 'common.date' | t }}</label>
          <input id="cr-date" type="date" class="input" [value]="reportDate()" (change)="reportDate.set(val($event))" />
        </div>
        <div #sheet class="rounded-lg border border-line p-4 text-[13px]">
          <div class="font-semibold text-[15px]">{{ 'banking.cash.dailyReport' | t }}</div>
          <div class="text-muted">{{ client()?.name }} · {{ reportDate() | date }}</div>
          <table class="table mt-3">
            <thead><tr><th>{{ 'banking.cash.number' | t }}</th><th>{{ 'common.description' | t }}</th><th class="num">{{ 'common.amount' | t }}</th></tr></thead>
            <tbody>
              <tr class="font-medium"><td colspan="2">{{ 'accounting.opening' | t }}</td><td class="num">{{ report().opening | money }}</td></tr>
              @for (e of report().entries; track e.id) {
                <tr><td class="tabular">{{ e.number }}</td><td>{{ e.description }}</td><td class="num" [class.text-danger]="e.amount < 0">{{ e.amount | money }}</td></tr>
              }
              <tr><td colspan="2">{{ 'banking.cash.receipts' | t }}</td><td class="num">{{ report().receipts | money }}</td></tr>
              <tr><td colspan="2">{{ 'banking.cash.payouts' | t }}</td><td class="num">{{ report().payouts | money }}</td></tr>
              <tr class="font-bold bg-surface-3"><td colspan="2">{{ 'accounting.closing' | t }}</td><td class="num">{{ report().closing | money }}</td></tr>
            </tbody>
          </table>
          <div class="mt-8 grid grid-cols-2 gap-8 text-xs text-muted"><div class="border-t border-line pt-1">{{ 'banking.cash.cashier' | t }}</div><div class="border-t border-line pt-1">{{ 'banking.cash.accountant' | t }}</div></div>
        </div>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="reportOpen.set(false)">{{ 'common.close' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="print(sheet)"><app-icon name="printer" [size]="15" />{{ 'common.print' | t }}</button>
        </div>
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashPage {
  private readonly data = inject(ScopedData);
  private readonly ctx = inject(WorkContext);
  private readonly svc = inject(BankingService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly addOpen = signal(false);
  protected readonly reportOpen = signal(false);
  protected readonly submitted = signal(false);
  protected readonly reportDate = signal(today());
  protected readonly client = computed(() => this.data.client(this.ctx.single()));

  /** All entries of the client in order with running balance. */
  private readonly all = computed(() => {
    const sorted = this.data
      .cashEntries()
      .filter((e) => e.clientId === this.ctx.single())
      .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
    let bal = 0;
    return sorted.map((e) => ({ e, balance: (bal += e.amount) }));
  });
  private readonly inPeriod = computed(() => {
    const { from, to } = this.ctx.period();
    return this.all().filter((r) => r.e.date >= from && r.e.date <= to);
  });
  protected readonly opening = computed(() => {
    const first = this.inPeriod()[0];
    const { from } = this.ctx.period();
    const before = this.all().filter((r) => r.e.date < from);
    return first ? first.balance - first.e.amount : (before.at(-1)?.balance ?? 0);
  });
  protected readonly balanceNow = computed(() => this.all().at(-1)?.balance ?? 0);
  protected readonly totals = computed(() => ({
    receipts: this.inPeriod().reduce((s, r) => s + Math.max(0, r.e.amount), 0),
    payouts: this.inPeriod().reduce((s, r) => s + Math.max(0, -r.e.amount), 0),
  }));
  protected readonly table = createTable(this.inPeriod, { pageSize: 15 });

  protected readonly report = computed(() => {
    const d = this.reportDate();
    const entries = this.all().filter((r) => r.e.date === d).map((r) => r.e);
    const opening = this.all().filter((r) => r.e.date < d).at(-1)?.balance ?? 0;
    const receipts = entries.reduce((s, e) => s + Math.max(0, e.amount), 0);
    const payouts = entries.reduce((s, e) => s + Math.max(0, -e.amount), 0);
    return { entries, opening, receipts, payouts, closing: opening + receipts - payouts };
  });

  protected readonly form = new FormGroup({
    type: new FormControl<'receipt' | 'payout'>('receipt', { nonNullable: true }),
    date: new FormControl(today(), { nonNullable: true, validators: Validators.required }),
    description: new FormControl('', { nonNullable: true, validators: Validators.required }),
    amount: new FormControl('', { nonNullable: true, validators: Validators.required }),
    counterAccount: new FormControl('6010', { nonNullable: true, validators: Validators.required }),
  });
  protected amountError(): string {
    const v = parseMoney(this.form.controls.amount.value);
    if (v === null || v <= 0) return 'invalid';
    if (this.form.controls.type.value === 'payout' && v > this.balanceNow()) return 'insufficient';
    return '';
  }
  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected onType(): void {
    this.form.controls.counterAccount.setValue(this.form.controls.type.value === 'receipt' ? '6010' : '5390');
  }
  protected openAdd(): void {
    this.form.reset({ type: 'receipt', date: today(), description: '', amount: '', counterAccount: '6010' });
    this.submitted.set(false);
    this.addOpen.set(true);
  }
  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.amountError()) return;
    const v = this.form.getRawValue();
    const cents = parseMoney(v.amount) ?? 0;
    const e = this.svc.addCashEntry({
      clientId: this.ctx.single(),
      date: v.date,
      description: v.description.trim(),
      amount: v.type === 'receipt' ? cents : -cents,
      counterAccount: v.counterAccount,
    });
    this.addOpen.set(false);
    this.toast.success('banking.cash.added', { number: e.number });
  }
  protected print(el: HTMLElement): void {
    printElement(el, `${this.i18n.t('banking.cash.dailyReport')} ${this.reportDate()}`);
  }
}
