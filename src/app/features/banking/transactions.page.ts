import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { today } from '../../core/data/dates';
import { convert, parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, ModalComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { BankingService } from './banking.service';

@Component({
  selector: 'app-transactions-page',
  imports: [
    ...I18N_PIPES,
    ReactiveFormsModule,
    RouterLink,
    PageHeaderComponent,
    EmptyStateComponent,
    ModalComponent,
    NoticeComponent,
    IconComponent,
    StatusBadgeComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    WorkFilterComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'banking.tx.title' | t" [subtitle]="'banking.tx.subtitle' | t">
        <button type="button" class="btn btn-secondary" (click)="openImport()"><app-icon name="file-up" [size]="15" />{{ 'banking.tx.import' | t }}</button>
        <button type="button" class="btn btn-primary" (click)="openAdd()"><app-icon name="plus" [size]="15" />{{ 'banking.tx.add' | t }}</button>
      </app-page-header>

      <div class="card mb-4">
        <div class="card-body pt-4 flex flex-wrap items-end gap-3">
          <app-work-filter [allowAll]="true" [showPeriod]="false" />
          <div>
            <label class="label" for="t-acc">{{ 'banking.tx.account' | t }}</label>
            <select id="t-acc" class="select" (change)="account.set(val($event))">
              <option value="">{{ 'common.all' | t }}</option>
              @for (a of accountOptions(); track a.id) {
                <option [value]="a.id">{{ a.bank.split(' ')[0] }} · {{ a.currency }} · …{{ a.iban.slice(-4) }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="t-dir">{{ 'banking.tx.direction' | t }}</label>
            <select id="t-dir" class="select" (change)="direction.set(val($event))">
              <option value="">{{ 'common.all' | t }}</option>
              <option value="in">{{ 'banking.tx.in' | t }}</option>
              <option value="out">{{ 'banking.tx.out' | t }}</option>
            </select>
          </div>
          <div>
            <label class="label" for="t-status">{{ 'common.status' | t }}</label>
            <select id="t-status" class="select" (change)="status.set(val($event))">
              <option value="">{{ 'common.all' | t }}</option>
              @for (s of ['unmatched', 'matched', 'ignored']; track s) {
                <option [value]="s">{{ 'status.transaction.' + s | t }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="t-from">{{ 'common.from' | t }}</label>
            <input id="t-from" type="date" class="input" (change)="from.set(val($event))" />
          </div>
          <div>
            <label class="label" for="t-to">{{ 'common.to' | t }}</label>
            <input id="t-to" type="date" class="input" (change)="to.set(val($event))" />
          </div>
          <div class="min-w-56 flex-1 max-w-xs">
            <label class="label">{{ 'common.search' | t }}</label>
            <app-search-input [placeholder]="'banking.tx.searchPh' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" />
          </div>
        </div>
      </div>

      <div class="card">
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th><app-sort-header key="date" [table]="table">{{ 'common.date' | t }}</app-sort-header></th>
                @if (ctx.listClient() === 'all') {
                  <th>{{ 'common.client' | t }}</th>
                }
                <th>{{ 'banking.tx.account' | t }}</th>
                <th><app-sort-header key="counterparty" [table]="table">{{ 'banking.tx.counterparty' | t }}</app-sort-header></th>
                <th>{{ 'common.description' | t }}</th>
                <th>{{ 'banking.tx.reference' | t }}</th>
                <th class="num"><app-sort-header key="amount" [table]="table">{{ 'common.amount' | t }}</app-sort-header></th>
                <th>{{ 'common.status' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (r of table.rows(); track r.t.id) {
                <tr>
                  <td class="tabular whitespace-nowrap">{{ r.t.date | date }}</td>
                  @if (ctx.listClient() === 'all') {
                    <td class="max-w-40 truncate text-muted">{{ r.client }}</td>
                  }
                  <td class="whitespace-nowrap text-muted">{{ r.acc }}</td>
                  <td class="max-w-48 truncate">{{ r.t.counterparty }}</td>
                  <td class="max-w-64 truncate" [title]="r.t.description">{{ r.t.description }}</td>
                  <td class="tabular text-muted">{{ r.t.reference }}</td>
                  <td class="num font-medium" [class.text-success]="r.t.amount > 0" [class.text-danger]="r.t.amount < 0">{{ r.t.amount > 0 ? '+' : '' }}{{ r.t.amount | money: r.currency }}</td>
                  <td>
                    <div class="flex items-center gap-2">
                      <app-status domain="transaction" [value]="r.t.status" />
                      @if (r.t.status === 'unmatched') {
                        <a class="text-xs text-accent hover:underline" routerLink="/banking/reconciliation" (click)="ctx.selected.set(r.t.clientId)">{{ 'banking.tx.reconcile' | t }}</a>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="font-semibold bg-surface-2">
                <td [attr.colspan]="ctx.listClient() === 'all' ? 6 : 5">{{ 'common.total' | t }} ({{ table.total() }}) – BAM</td>
                <td class="num">
                  <div class="text-success">+{{ totals().in | money }}</div>
                  <div class="text-danger">−{{ totals().out | money }}</div>
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
        @if (table.total() === 0) {
          <app-empty icon="landmark" [title]="'common.noResults' | t" />
        }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-modal [(open)]="addOpen" size="md" [title]="'banking.tx.add' | t">
        <form [formGroup]="form" class="grid grid-cols-2 gap-3" (ngSubmit)="save()">
          <div class="col-span-2">
            <label class="label" for="tf-acc">{{ 'banking.tx.account' | t }}</label>
            <select id="tf-acc" class="select" formControlName="bankAccountId" [class.invalid]="submitted() && form.controls.bankAccountId.invalid">
              <option value="">{{ 'common.select' | t }}</option>
              @for (a of formAccounts(); track a.id) {
                <option [value]="a.id">{{ clientName(a.clientId) }} – {{ a.bank.split(' ')[0] }} {{ a.currency }}</option>
              }
            </select>
            @if (submitted() && form.controls.bankAccountId.invalid) {
              <div class="field-error">{{ 'common.required' | t }}</div>
            }
          </div>
          <div>
            <label class="label" for="tf-dir">{{ 'banking.tx.direction' | t }}</label>
            <select id="tf-dir" class="select" formControlName="direction">
              <option value="in">{{ 'banking.tx.in' | t }}</option>
              <option value="out">{{ 'banking.tx.out' | t }}</option>
            </select>
          </div>
          <div>
            <label class="label" for="tf-date">{{ 'common.date' | t }}</label>
            <input id="tf-date" type="date" class="input" formControlName="date" />
          </div>
          <div>
            <label class="label" for="tf-amount">{{ 'common.amount' | t }}</label>
            <input id="tf-amount" class="input text-right tabular" inputmode="decimal" formControlName="amount" placeholder="0,00" [class.invalid]="submitted() && amountBad()" />
            @if (submitted() && amountBad()) {
              <div class="field-error">{{ 'common.invalidAmount' | t }}</div>
            }
          </div>
          <div>
            <label class="label" for="tf-ref">{{ 'banking.tx.reference' | t }}</label>
            <input id="tf-ref" class="input" formControlName="reference" />
          </div>
          <div class="col-span-2">
            <label class="label" for="tf-cp">{{ 'banking.tx.counterparty' | t }}</label>
            <input id="tf-cp" class="input" formControlName="counterparty" [class.invalid]="submitted() && form.controls.counterparty.invalid" />
          </div>
          <div class="col-span-2">
            <label class="label" for="tf-desc">{{ 'common.description' | t }}</label>
            <input id="tf-desc" class="input" formControlName="description" [class.invalid]="submitted() && form.controls.description.invalid" />
          </div>
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="addOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="save()">{{ 'common.save' | t }}</button>
        </div>
      </app-modal>

      <app-modal [(open)]="importOpen" size="md" [title]="'banking.tx.import' | t" [subtitle]="'banking.tx.importHint' | t">
        <div class="space-y-3">
          <app-notice tone="warning">{{ 'banking.tx.importSimulated' | t }}</app-notice>
          <div>
            <label class="label" for="imp-acc">{{ 'banking.tx.account' | t }}</label>
            <select id="imp-acc" class="select" (change)="importAccount.set(val($event))">
              @for (a of formAccounts(); track a.id) {
                <option [value]="a.id" [selected]="a.id === importAccount()">{{ clientName(a.clientId) }} – {{ a.bank.split(' ')[0] }} {{ a.currency }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="imp-file">{{ 'banking.tx.statementFile' | t }}</label>
            <input id="imp-file" type="file" class="input h-auto py-1.5" accept=".pdf,.csv,.xml,.sta,.mt940" (change)="importFile.set(fileName($event))" />
          </div>
          @if (importError()) {
            <div class="field-error">{{ 'banking.tx.err.noFile' | t }}</div>
          }
        </div>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="importOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="runImport()"><app-icon name="file-up" [size]="15" />{{ 'banking.tx.runImport' | t }}</button>
        </div>
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionsPage {
  protected readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  private readonly svc = inject(BankingService);
  private readonly toast = inject(ToastService);

  protected readonly account = signal('');
  protected readonly direction = signal('');
  protected readonly status = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly addOpen = signal(false);
  protected readonly importOpen = signal(false);
  protected readonly submitted = signal(false);
  protected readonly importAccount = signal('');
  protected readonly importFile = signal('');
  protected readonly importError = signal(false);

  protected readonly accountOptions = computed(() => {
    const cid = this.ctx.listClient();
    return this.data.bankAccounts().filter((a) => cid === 'all' || a.clientId === cid);
  });
  /** Accounts for forms: the selected client's, or all when none is selected. */
  protected readonly formAccounts = this.accountOptions;

  private readonly rows = computed(() => {
    const cid = this.ctx.listClient();
    const accounts = new Map(this.data.bankAccounts().map((a) => [a.id, a]));
    const acc = this.account();
    const dir = this.direction();
    const st = this.status();
    const from = this.from();
    const to = this.to();
    return this.data
      .bankTransactions()
      .filter(
        (t) =>
          (cid === 'all' || t.clientId === cid) &&
          (!acc || t.bankAccountId === acc) &&
          (!dir || (dir === 'in' ? t.amount > 0 : t.amount < 0)) &&
          (!st || t.status === st) &&
          (!from || t.date >= from) &&
          (!to || t.date <= to),
      )
      .map((t) => {
        const a = accounts.get(t.bankAccountId);
        return {
          t,
          currency: a?.currency ?? 'BAM',
          acc: a ? `${a.bank.split(' ')[0]} ${a.currency}` : '',
          client: this.data.client(t.clientId)?.name ?? '',
        };
      });
  });
  protected readonly table = createTable(this.rows, {
    search: (r) => `${r.t.counterparty} ${r.t.description} ${r.t.reference} ${r.client}`,
    sort: { date: (r) => r.t.date, counterparty: (r) => r.t.counterparty, amount: (r) => r.t.amount },
    initialSort: ['date', 'desc'],
    pageSize: 15,
  });
  protected readonly totals = computed(() => {
    let inflow = 0;
    let out = 0;
    for (const r of this.table.filtered()) {
      const bam = convert(Math.abs(r.t.amount), r.currency, 'BAM');
      if (r.t.amount > 0) inflow += bam;
      else out += bam;
    }
    return { in: inflow, out };
  });

  protected val(e: Event): string {
    return (e.target as HTMLInputElement | HTMLSelectElement).value;
  }
  protected clientName(id: string): string {
    return this.data.client(id)?.name ?? '';
  }
  protected fileName(e: Event): string {
    return (e.target as HTMLInputElement).files?.[0]?.name ?? '';
  }

  protected readonly form = new FormGroup({
    bankAccountId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    direction: new FormControl<'in' | 'out'>('in', { nonNullable: true }),
    date: new FormControl(today(), { nonNullable: true, validators: Validators.required }),
    amount: new FormControl('', { nonNullable: true, validators: Validators.required }),
    reference: new FormControl('', { nonNullable: true }),
    counterparty: new FormControl('', { nonNullable: true, validators: Validators.required }),
    description: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  protected amountBad(): boolean {
    const v = parseMoney(this.form.controls.amount.value);
    return v === null || v <= 0;
  }
  protected openAdd(): void {
    this.form.reset({ bankAccountId: this.formAccounts()[0]?.id ?? '', direction: 'in', date: today(), amount: '', reference: '', counterparty: '', description: '' });
    this.submitted.set(false);
    this.addOpen.set(true);
  }
  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.amountBad()) return;
    const v = this.form.getRawValue();
    const acc = this.data.bankAccounts().find((a) => a.id === v.bankAccountId);
    if (!acc) return;
    const cents = parseMoney(v.amount) ?? 0;
    this.svc.addTransaction({
      bankAccountId: acc.id,
      clientId: acc.clientId,
      date: v.date,
      description: v.description.trim(),
      counterparty: v.counterparty.trim(),
      reference: v.reference.trim(),
      amount: v.direction === 'in' ? cents : -cents,
    });
    this.addOpen.set(false);
    this.toast.success('banking.tx.added');
  }

  protected openImport(): void {
    this.importAccount.set(this.formAccounts()[0]?.id ?? '');
    this.importFile.set('');
    this.importError.set(false);
    this.importOpen.set(true);
  }
  protected runImport(): void {
    if (!this.importFile()) {
      this.importError.set(true);
      return;
    }
    const created = this.svc.importStatement(this.importAccount(), this.importFile());
    this.importOpen.set(false);
    this.toast.success('banking.tx.imported', { n: created.length });
  }
}
