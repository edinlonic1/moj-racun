import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SessionService } from '../../core/auth/session.service';
import { addMonths, today } from '../../core/data/dates';
import { FixedAsset } from '../../core/data/models';
import { parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { formatMoney, I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { BarChartComponent } from '../../shared/charts/charts';
import { IconComponent } from '../../shared/ui/icon';
import { DrawerComponent, EmptyStateComponent, KpiComponent, ModalComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { csvAmount, downloadCsv } from '../accounting/export-util';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { accumulatedAt, yearlySchedule } from './assets.logic';
import { AssetsService } from './assets.service';

type Category = FixedAsset['category'];
const CATEGORIES: Category[] = ['buildings', 'vehicles', 'equipment', 'it', 'furniture', 'intangible'];

@Component({
  selector: 'app-assets-page',
  imports: [...I18N_PIPES, ReactiveFormsModule, PageHeaderComponent, KpiComponent, EmptyStateComponent, DrawerComponent, ModalComponent, IconComponent, StatusBadgeComponent, PaginationComponent, SearchInputComponent, SortHeaderComponent, WorkFilterComponent, BarChartComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'assets.title' | t" [subtitle]="'assets.subtitle' | t">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><app-icon name="download" [size]="15" />{{ 'common.exportCsv' | t }}</button>
        <button type="button" class="btn btn-secondary" [disabled]="!canPost()" [attr.title]="canPost() ? null : ('assets.noRight' | t)" (click)="openPost()"><app-icon name="calculator" [size]="15" />{{ 'assets.postDepreciation' | t }}</button>
        <button type="button" class="btn btn-primary" (click)="openAdd()"><app-icon name="plus" [size]="15" />{{ 'assets.add' | t }}</button>
      </app-page-header>

      <div class="card mb-4"><div class="card-body pt-4 flex flex-wrap items-end gap-3">
        <app-work-filter [allowAll]="true" [showPeriod]="false" />
        <div><label class="label" for="as-cat">{{ 'common.category' | t }}</label>
          <select id="as-cat" class="select" (change)="fCat.set(val($event)); table.page.set(1)"><option value="">{{ 'common.all' | t }}</option>@for (c of categories; track c) { <option [value]="c">{{ 'enums.assetCategory.' + c | t }}</option> }</select></div>
        <div><label class="label" for="as-st">{{ 'common.status' | t }}</label>
          <select id="as-st" class="select" (change)="fStatus.set(val($event)); table.page.set(1)"><option value="">{{ 'common.all' | t }}</option><option value="active">{{ 'status.asset.active' | t }}</option><option value="disposed">{{ 'status.asset.disposed' | t }}</option></select></div>
        <div class="min-w-56 flex-1 max-w-sm"><label class="label">{{ 'common.search' | t }}</label><app-search-input [value]="table.query()" [placeholder]="'assets.search' | t" (valueChange)="table.setQuery($event)" /></div>
      </div></div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <app-kpi [label]="'assets.totalCost' | t" [value]="(totals().cost | money)" icon="package" />
        <app-kpi [label]="'assets.totalAccumulated' | t" [value]="(totals().acc | money)" icon="trending-down" tone="warning" />
        <app-kpi [label]="'assets.totalBook' | t" [value]="(totals().book | money)" icon="landmark" tone="success" />
        <app-kpi [label]="'assets.activeCount' | t" [value]="totals().count" icon="list-checks" tone="neutral" />
      </div>

      <div class="card">
        <div class="overflow-x-auto"><table class="table">
          <thead><tr>
            <th><app-sort-header key="inv" [table]="table">{{ 'assets.inventoryNo' | t }}</app-sort-header></th>
            <th><app-sort-header key="name" [table]="table">{{ 'common.name' | t }}</app-sort-header></th>
            <th><app-sort-header key="client" [table]="table">{{ 'common.client' | t }}</app-sort-header></th>
            <th><app-sort-header key="date" [table]="table">{{ 'assets.acquisition' | t }}</app-sort-header></th>
            <th class="num"><app-sort-header key="cost" [table]="table">{{ 'assets.cost' | t }}</app-sort-header></th>
            <th class="num">{{ 'assets.rate' | t }}</th>
            <th class="num"><app-sort-header key="acc" [table]="table">{{ 'assets.accumulated' | t }}</app-sort-header></th>
            <th class="num"><app-sort-header key="book" [table]="table">{{ 'assets.bookValue' | t }}</app-sort-header></th>
            <th>{{ 'common.status' | t }}</th>
          </tr></thead>
          <tbody>
            @for (r of table.rows(); track r.a.id) {
              <tr class="cursor-pointer" tabindex="0" (click)="selectedId.set(r.a.id)" (keydown.enter)="selectedId.set(r.a.id)" [class.opacity-60]="r.a.status === 'disposed'">
                <td class="tabular">{{ r.a.inventoryNo }}</td>
                <td class="font-medium">{{ r.a.name }}<div class="text-xs text-muted font-normal">{{ 'enums.assetCategory.' + r.a.category | t }}</div></td>
                <td>{{ r.client }}</td>
                <td class="tabular">{{ r.a.acquisitionDate | date }}</td>
                <td class="num">{{ r.a.cost | money }}</td>
                <td class="num">{{ r.a.depreciationRatePct | num: 1 }}%</td>
                <td class="num">{{ r.acc | money }}</td>
                <td class="num font-medium">{{ r.book | money }}</td>
                <td><app-status domain="asset" [value]="r.a.status" /></td>
              </tr>
            }
          </tbody>
          <tfoot><tr class="font-semibold bg-surface-2"><td colspan="4">{{ 'common.total' | t }} ({{ 'assets.activeOnly' | t }})</td><td class="num">{{ totals().cost | money }}</td><td></td><td class="num">{{ totals().acc | money }}</td><td class="num">{{ totals().book | money }}</td><td></td></tr></tfoot>
        </table></div>
        @if (table.total() === 0) {
          <app-empty icon="package" [title]="'assets.empty' | t"><button type="button" class="btn btn-primary" (click)="openAdd()">{{ 'assets.add' | t }}</button></app-empty>
        }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-drawer [open]="!!detail()" (openChange)="selectedId.set(null)" [width]="640" [title]="detail()?.name ?? ''" [subtitle]="(detail()?.inventoryNo ?? '') + ' · ' + clientName(detail()?.clientId)">
        @if (detail(); as a) {
          <div class="grid grid-cols-3 gap-3 mb-4 text-[13px]">
            <div class="rounded-lg bg-surface-2 px-3 py-2"><div class="text-xs text-muted">{{ 'assets.cost' | t }}</div><div class="font-semibold tabular">{{ a.cost | money }}</div></div>
            <div class="rounded-lg bg-surface-2 px-3 py-2"><div class="text-xs text-muted">{{ 'assets.accumulated' | t }}</div><div class="font-semibold tabular">{{ accNow(a) | money }}</div></div>
            <div class="rounded-lg bg-surface-2 px-3 py-2"><div class="text-xs text-muted">{{ 'assets.bookValue' | t }}</div><div class="font-semibold tabular">{{ (a.cost - accNow(a)) | money }}</div></div>
          </div>
          <div class="text-xs text-muted mb-3">{{ 'enums.assetCategory.' + a.category | t }} · {{ 'assets.acquisition' | t }} {{ a.acquisitionDate | date }} · {{ a.depreciationRatePct | num: 1 }}% / {{ 'assets.perYear' | t }} <app-status domain="asset" [value]="a.status" /></div>
          <div class="card mb-4"><div class="card-header"><div class="card-title">{{ 'assets.scheduleChart' | t }}</div></div>
            <div class="card-body"><app-bar-chart [labels]="scheduleLabels()" [series]="scheduleSeries()" [height]="200" [fmt]="fmtMoney" [fmtAxis]="fmtCompact" [ariaLabel]="'assets.scheduleChart' | t" /></div></div>
          <div class="card overflow-x-auto"><table class="table">
            <thead><tr><th>{{ 'assets.year' | t }}</th><th class="num">{{ 'assets.opening' | t }}</th><th class="num">{{ 'assets.charge' | t }}</th><th class="num">{{ 'assets.closing' | t }}</th><th class="num">{{ 'assets.bookValue' | t }}</th></tr></thead>
            <tbody>@for (s of schedule(); track s.year) {
              <tr [class.bg-accent-soft]="s.year === currentYear"><td class="tabular">{{ s.year }}</td><td class="num">{{ s.opening | money }}</td><td class="num">{{ s.charge | money }}</td><td class="num">{{ s.closing | money }}</td><td class="num font-medium">{{ s.bookValue | money }}</td></tr>
            }</tbody>
          </table></div>
        }
        <div footer class="contents">
          @if (detail()?.status === 'active') {
            <button type="button" class="btn btn-danger" (click)="dispose()"><app-icon name="trash-2" [size]="15" />{{ 'assets.dispose' | t }}</button>
          }
          <button type="button" class="btn btn-secondary" (click)="selectedId.set(null)">{{ 'common.close' | t }}</button>
        </div>
      </app-drawer>

      <app-drawer [(open)]="addOpen" [width]="480" [title]="'assets.add' | t">
        <form [formGroup]="form" class="grid gap-4" (ngSubmit)="saveNew()">
          <div><label class="label" for="af-client">{{ 'common.client' | t }}</label>
            <select id="af-client" class="select" formControlName="clientId">@for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select></div>
          <div><label class="label" for="af-name">{{ 'common.name' | t }}</label>
            <input id="af-name" class="input" formControlName="name" [class.invalid]="bad('name')" />
            @if (bad('name')) { <div class="field-error">{{ 'common.required' | t }}</div> }</div>
          <div><label class="label" for="af-cat">{{ 'common.category' | t }}</label>
            <select id="af-cat" class="select" formControlName="category" (change)="suggestRate()">@for (c of categories; track c) { <option [value]="c">{{ 'enums.assetCategory.' + c | t }}</option> }</select></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="label" for="af-date">{{ 'assets.acquisition' | t }}</label><input id="af-date" type="date" class="input" formControlName="acquisitionDate" [class.invalid]="bad('acquisitionDate')" />
              @if (bad('acquisitionDate')) { <div class="field-error">{{ 'common.required' | t }}</div> }</div>
            <div><label class="label" for="af-rate">{{ 'assets.rate' | t }}</label><input id="af-rate" type="number" step="0.1" class="input text-right" formControlName="rate" [class.invalid]="bad('rate')" />
              @if (bad('rate')) { <div class="field-error">{{ 'assets.rateError' | t }}</div> }</div>
          </div>
          <div><label class="label" for="af-cost">{{ 'assets.cost' | t }}</label><input id="af-cost" class="input text-right tabular" inputmode="decimal" formControlName="cost" placeholder="0,00" [class.invalid]="bad('cost')" />
            @if (bad('cost')) { <div class="field-error">{{ 'common.invalidAmount' | t }}</div> }</div>
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="addOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="saveNew()">{{ 'common.save' | t }}</button>
        </div>
      </app-drawer>

      <app-modal [(open)]="postOpen" size="sm" [title]="'assets.postDepreciation' | t" [subtitle]="'assets.postHint' | t">
        <div class="grid gap-3">
          <div><label class="label" for="pd-client">{{ 'common.client' | t }}</label>
            <select id="pd-client" class="select" (change)="postClient.set(val($event))">@for (c of clients(); track c.id) { <option [value]="c.id" [selected]="c.id === postClient()">{{ c.name }}</option> }</select></div>
          <div><label class="label" for="pd-month">{{ 'assets.month' | t }}</label>
            <input id="pd-month" type="month" class="input" [value]="postMonth()" [max]="currentMonth" (change)="postMonth.set(val($event))" /></div>
          <div class="rounded-lg bg-surface-2 px-3 py-2 text-[13px]">{{ 'assets.postPreview' | t }}: <b class="tabular">{{ postAmount() | money }}</b>
            @if (alreadyPosted()) { <div class="text-warning text-xs mt-1">{{ 'assets.alreadyPosted' | t }}</div> }</div>
        </div>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="postOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" [disabled]="alreadyPosted() || postAmount() <= 0" (click)="post()">{{ 'assets.post' | t }}</button>
        </div>
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssetsPage {
  private readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  private readonly svc = inject(AssetsService);
  private readonly session = inject(SessionService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly categories = CATEGORIES;
  protected readonly currentMonth = today().slice(0, 7);
  protected readonly currentYear = Number(today().slice(0, 4));
  protected readonly fCat = signal('');
  protected readonly fStatus = signal('');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly addOpen = signal(false);
  protected readonly postOpen = signal(false);
  protected readonly submitted = signal(false);
  protected readonly postClient = signal('');
  protected readonly postMonth = signal(addMonths(today(), -1).slice(0, 7));
  protected readonly clients = this.data.activeClients;
  protected readonly canPost = computed(() => this.session.allowed('journal.post'));
  protected readonly fmtMoney = (v: number) => formatMoney(Math.round(v), this.i18n.lang());
  protected readonly fmtCompact = (v: number) => formatMoney(Math.round(v), this.i18n.lang(), 'BAM', true);

  private readonly rows = computed(() => {
    const only = this.ctx.listClient();
    const names = new Map(this.data.clients().map((c) => [c.id, c.name]));
    return this.data
      .fixedAssets()
      .filter((a) => (only === 'all' || a.clientId === only) && (!this.fCat() || a.category === this.fCat()) && (!this.fStatus() || a.status === this.fStatus()))
      .map((a) => {
        const acc = accumulatedAt(a, this.currentMonth);
        return { a, client: names.get(a.clientId) ?? '—', acc, book: a.cost - acc };
      });
  });
  protected readonly table = createTable(this.rows, {
    search: (r) => `${r.a.name} ${r.a.inventoryNo} ${r.client}`,
    sort: { inv: (r) => r.a.inventoryNo, name: (r) => r.a.name, client: (r) => r.client, date: (r) => r.a.acquisitionDate, cost: (r) => r.a.cost, acc: (r) => r.acc, book: (r) => r.book },
    initialSort: ['inv', 'asc'],
    pageSize: 10,
  });
  protected readonly totals = computed(() =>
    this.rows()
      .filter((r) => r.a.status === 'active')
      .reduce((t, r) => ({ cost: t.cost + r.a.cost, acc: t.acc + r.acc, book: t.book + r.book, count: t.count + 1 }), { cost: 0, acc: 0, book: 0, count: 0 }),
  );

  protected readonly detail = computed(() => this.data.fixedAssets().find((a) => a.id === this.selectedId()) ?? null);
  protected readonly schedule = computed(() => (this.detail() ? yearlySchedule(this.detail()!) : []));
  protected readonly scheduleLabels = computed(() => this.schedule().map((s) => String(s.year)));
  protected readonly scheduleSeries = computed(() => [
    { name: this.i18n.t('assets.charge'), values: this.schedule().map((s) => s.charge) },
  ]);

  protected readonly postAmount = computed(() =>
    this.data
      .fixedAssets()
      .filter((a) => a.clientId === this.postClient() && a.status === 'active')
      .reduce((s, a) => s + (accumulatedAt(a, this.postMonth()) - accumulatedAt(a, addMonths(this.postMonth() + '-01', -1).slice(0, 7))), 0),
  );
  protected readonly alreadyPosted = computed(
    () => this.data.journalEntries().some((e) => e.clientId === this.postClient() && e.source.type === 'depreciation' && e.source.id === this.postMonth() && e.status !== 'reversed'),
  );

  protected readonly form = new FormGroup({
    clientId: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    category: new FormControl<Category>('equipment', { nonNullable: true }),
    acquisitionDate: new FormControl(today(), { nonNullable: true, validators: [Validators.required] }),
    rate: new FormControl(20, { nonNullable: true, validators: [Validators.required, Validators.min(0.1), Validators.max(100)] }),
    cost: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, (c) => ((parseMoney(String(c.value ?? '')) ?? 0) > 0 ? null : { amount: true })],
    }),
  });

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected clientName(id: string | undefined): string {
    return this.data.client(id)?.name ?? '';
  }
  protected accNow(a: FixedAsset): number {
    return accumulatedAt(a, this.currentMonth);
  }
  protected bad(n: keyof typeof this.form.controls): boolean {
    return this.submitted() && this.form.controls[n].invalid;
  }
  protected suggestRate(): void {
    const rates: Record<Category, number> = { buildings: 2.5, vehicles: 20, equipment: 14.3, it: 33.3, furniture: 12.5, intangible: 20 };
    this.form.controls.rate.setValue(rates[this.form.controls.category.value]);
  }
  protected openAdd(): void {
    this.submitted.set(false);
    this.form.reset({ clientId: this.ctx.single(), name: '', category: 'equipment', acquisitionDate: today(), rate: 14.3, cost: '' });
    this.addOpen.set(true);
  }
  protected saveNew(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const a = this.svc.add({ clientId: v.clientId, name: v.name.trim(), category: v.category, acquisitionDate: v.acquisitionDate, cost: parseMoney(v.cost) ?? 0, depreciationRatePct: v.rate });
    this.addOpen.set(false);
    this.toast.success('assets.toastAdded', { no: a.inventoryNo });
  }
  protected async dispose(): Promise<void> {
    const a = this.detail();
    if (!a) return;
    const ok = await this.confirm.ask({ titleKey: 'assets.dispose', messageKey: 'assets.disposeConfirm', params: { name: a.name }, danger: true });
    if (!ok) return;
    this.svc.dispose(a.id);
    this.toast.success('assets.toastDisposed');
  }
  protected openPost(): void {
    this.postClient.set(this.ctx.single());
    this.postOpen.set(true);
  }
  protected post(): void {
    const r = this.svc.postMonth(this.postClient(), this.postMonth());
    if (r.ok) {
      this.postOpen.set(false);
      this.toast.success('assets.toastPosted', { amount: formatMoney(r.amount, this.i18n.lang()) });
    } else this.toast.warning('assets.postFail.' + r.reason);
  }
  protected exportCsv(): void {
    downloadCsv('fixed-assets.csv', [
      ['inventory_no', 'name', 'client', 'category', 'acquisition', 'cost', 'rate_pct', 'accumulated', 'book_value', 'status'],
      ...this.table.filtered().map((r) => [r.a.inventoryNo, r.a.name, r.client, r.a.category, r.a.acquisitionDate, csvAmount(r.a.cost), r.a.depreciationRatePct, csvAmount(r.acc), csvAmount(r.book), r.a.status]),
    ]);
  }
}
