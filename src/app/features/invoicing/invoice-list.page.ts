import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { today } from '../../core/data/dates';
import { Invoice, InvoiceStatus } from '../../core/data/models';
import { convert, invoiceTotals, parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { DrawerComponent, EmptyStateComponent, ModalComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import {
  PaginationComponent,
  SearchInputComponent,
  SortHeaderComponent,
  createTable,
} from '../../shared/ui/table';
import { csvAmount, downloadCsv } from '../accounting/export-util';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { InvoiceEditorComponent } from './invoice-editor';
import { InvoicePreviewComponent } from './invoice-preview';
import { effectiveStatus, formatNumber, grossOf, openAmount, validTemplate } from './invoicing.logic';
import { InvoicingService } from './invoicing.service';

const STATUSES: InvoiceStatus[] = ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled'];

@Component({
  selector: 'app-invoice-list-page',
  imports: [
    ...I18N_PIPES,
    ReactiveFormsModule,
    RouterLink,
    PageHeaderComponent,
    NoticeComponent,
    EmptyStateComponent,
    DrawerComponent,
    ModalComponent,
    IconComponent,
    StatusBadgeComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    WorkFilterComponent,
    InvoiceEditorComponent,
    InvoicePreviewComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="(kind() === 'sales' ? 'invoicing.sales.title' : 'invoicing.purchases.title') | t" [subtitle]="(kind() === 'sales' ? 'invoicing.sales.subtitle' : 'invoicing.purchases.subtitle') | t">
        @if (kind() === 'sales') {
          <button type="button" class="btn btn-secondary" (click)="openTemplate()">
            <app-icon name="settings" [size]="15" />{{ 'invoicing.templates.button' | t }}
          </button>
        }
        <button type="button" class="btn btn-primary" (click)="newInvoice()">
          <app-icon name="plus" [size]="15" />{{ (kind() === 'sales' ? 'invoicing.editor.newSales' : 'invoicing.editor.newPurchase') | t }}
        </button>
      </app-page-header>
      @if (kind() === 'sales') {
        <div class="mb-4"><app-notice tone="info">{{ 'invoicing.sales.fiscalNotice' | t }}</app-notice></div>
      }

      <div class="card mb-4">
        <div class="card-body pt-4 flex flex-wrap items-end gap-3">
          <app-work-filter [allowAll]="true" [showPeriod]="false" />
          <div>
            <label class="label" for="i-status">{{ 'common.status' | t }}</label>
            <select id="i-status" class="select" (change)="status.set(val($event))">
              <option value="">{{ 'common.all' | t }}</option>
              @for (s of statuses; track s) {
                <option [value]="s">{{ 'status.invoice.' + s | t }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="i-partner">{{ (kind() === 'sales' ? 'invoicing.customer' : 'invoicing.supplierLabel') | t }}</label>
            <select id="i-partner" class="select" (change)="partner.set(val($event))">
              <option value="">{{ 'common.all' | t }}</option>
              @for (p of partnerOptions(); track p.id) {
                <option [value]="p.id">{{ p.name }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="i-cur">{{ 'common.currency' | t }}</label>
            <select id="i-cur" class="select" (change)="currency.set(val($event))">
              <option value="">{{ 'common.all' | t }}</option>
              <option value="BAM">BAM</option>
              <option value="EUR">EUR</option>
            </select>
          </div>
          <div>
            <label class="label" for="i-from">{{ 'common.from' | t }}</label>
            <input id="i-from" type="date" class="input" (change)="from.set(val($event))" />
          </div>
          <div>
            <label class="label" for="i-to">{{ 'common.to' | t }}</label>
            <input id="i-to" type="date" class="input" (change)="to.set(val($event))" />
          </div>
          <div class="min-w-56 flex-1 max-w-xs">
            <label class="label">{{ 'common.search' | t }}</label>
            <app-search-input [placeholder]="'invoicing.searchPh' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" />
          </div>
        </div>
      </div>

      <div class="card">
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th><app-sort-header key="number" [table]="table">{{ 'invoicing.number' | t }}</app-sort-header></th>
                <th><app-sort-header key="partner" [table]="table">{{ (kind() === 'sales' ? 'invoicing.customer' : 'invoicing.supplierLabel') | t }}</app-sort-header></th>
                @if (ctx.listClient() === 'all') {
                  <th>{{ 'common.client' | t }}</th>
                }
                <th><app-sort-header key="issue" [table]="table">{{ 'invoicing.issueDate' | t }}</app-sort-header></th>
                <th><app-sort-header key="due" [table]="table">{{ 'invoicing.dueDate' | t }}</app-sort-header></th>
                <th class="num"><app-sort-header key="gross" [table]="table">{{ 'invoicing.totalGross' | t }}</app-sort-header></th>
                <th class="num"><app-sort-header key="open" [table]="table">{{ 'invoicing.openAmount' | t }}</app-sort-header></th>
                <th>{{ 'common.status' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (r of table.rows(); track r.inv.id) {
                <tr class="cursor-pointer" tabindex="0" (click)="open(r.inv.id)" (keydown.enter)="open(r.inv.id)">
                  <td class="tabular font-medium whitespace-nowrap">{{ r.inv.number }}</td>
                  <td class="max-w-56 truncate">{{ r.partner }}</td>
                  @if (ctx.listClient() === 'all') {
                    <td class="max-w-44 truncate text-muted">{{ r.client }}</td>
                  }
                  <td class="tabular whitespace-nowrap">{{ r.inv.issueDate | date }}</td>
                  <td class="tabular whitespace-nowrap" [class.text-danger]="r.status === 'overdue'">{{ r.inv.dueDate | date }}</td>
                  <td class="num">{{ r.gross | money: r.inv.currency }}</td>
                  <td class="num" [class.text-danger]="r.status === 'overdue'">{{ r.open | money: r.inv.currency }}</td>
                  <td><app-status domain="invoice" [value]="r.status" /></td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr class="font-semibold bg-surface-2">
                <td [attr.colspan]="ctx.listClient() === 'all' ? 5 : 4">{{ 'common.total' | t }} ({{ table.total() }}) – BAM</td>
                <td class="num">{{ totals().gross | money }}</td>
                <td class="num">{{ totals().open | money }}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
        @if (table.total() === 0) {
          <app-empty icon="receipt" [title]="'common.noResults' | t" />
        }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-drawer [open]="!!selected()" (openChange)="close()" [width]="820" [title]="selected()?.number ?? ''" [subtitle]="selectedPartner()">
        @if (selected(); as inv) {
          <div class="flex items-center gap-2 mb-4">
            <app-status domain="invoice" [value]="selectedStatus()" />
            @if (inv.journalEntryId) {
              <a class="text-xs text-accent hover:underline" routerLink="/accounting/journal" [queryParams]="{ open: inv.journalEntryId }">{{ 'invoicing.viewEntry' | t }} →</a>
            }
            @if (inv.documentId) {
              <a class="text-xs text-accent hover:underline" routerLink="/documents" [queryParams]="{ open: inv.documentId }">{{ 'invoicing.viewDocument' | t }} →</a>
            }
          </div>
          <app-invoice-preview [invoice]="inv" />
        }
        <div footer class="contents">
          @if (selected(); as inv) {
            <button type="button" class="btn btn-ghost" (click)="exportCsv(inv)"><app-icon name="download" [size]="15" />CSV</button>
            <button type="button" class="btn btn-secondary" (click)="preview()?.print()"><app-icon name="printer" [size]="15" />{{ 'invoicing.printPdf' | t }}</button>
            @if (inv.status === 'draft') {
              <button type="button" class="btn btn-ghost text-danger" (click)="cancel(inv)"><app-icon name="x-circle" [size]="15" />{{ 'invoicing.cancelDraft' | t }}</button>
              <button type="button" class="btn btn-secondary" (click)="edit(inv)"><app-icon name="pencil" [size]="15" />{{ 'common.edit' | t }}</button>
              @if (session.allowed('invoice.issue')) {
                @if (inv.kind === 'sales') {
                  <button type="button" class="btn btn-primary" (click)="issue(inv)"><app-icon name="send" [size]="15" />{{ 'invoicing.issue' | t }}</button>
                } @else {
                  <button type="button" class="btn btn-primary" (click)="edit(inv)"><app-icon name="check" [size]="15" />{{ 'invoicing.reviewAndBook' | t }}</button>
                }
              }
            } @else if (canPay(inv)) {
              @if (inv.paidAmount === 0 && session.allowed('invoice.issue')) {
                <button type="button" class="btn btn-danger" (click)="cancel(inv)"><app-icon name="rotate-ccw" [size]="15" />{{ 'invoicing.storno' | t }}</button>
              }
              <button type="button" class="btn btn-primary" (click)="openPayment(inv)"><app-icon name="wallet" [size]="15" />{{ 'invoicing.recordPayment' | t }}</button>
            }
          }
        </div>
      </app-drawer>

      <app-modal [open]="payOpen()" (openChange)="payOpen.set($event)" size="sm" [title]="'invoicing.payment.title' | t" [subtitle]="selected()?.number ?? ''">
        <form [formGroup]="payForm" class="space-y-3" (ngSubmit)="submitPayment()">
          <div>
            <label class="label" for="pay-amount">{{ 'common.amount' | t }} ({{ selected()?.currency }})</label>
            <input id="pay-amount" class="input text-right tabular" formControlName="amount" inputmode="decimal" [class.invalid]="paySubmitted() && payError()" />
            @if (paySubmitted() && payError()) {
              <div class="field-error">{{ 'invoicing.payment.err.' + payError() | t }}</div>
            }
            <div class="mt-1 text-xs text-muted">{{ 'invoicing.openAmount' | t }}: {{ selectedOpen() | money: selected()?.currency }}</div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label" for="pay-date">{{ 'common.date' | t }}</label>
              <input id="pay-date" type="date" class="input" formControlName="date" />
            </div>
            <div>
              <label class="label" for="pay-method">{{ 'invoicing.payment.method' | t }}</label>
              <select id="pay-method" class="select" formControlName="cashAccount">
                <option value="2410">{{ 'invoicing.payment.bank' | t }}</option>
                <option value="2430">{{ 'invoicing.payment.cash' | t }}</option>
              </select>
            </div>
          </div>
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="payOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="submitPayment()">{{ 'common.confirm' | t }}</button>
        </div>
      </app-modal>

      <app-modal [(open)]="tplOpen" size="md" [title]="'invoicing.templates.title' | t" [subtitle]="'invoicing.templates.hint' | t">
        <div class="space-y-3">
          <div>
            <label class="label" for="tpl-client">{{ 'common.client' | t }}</label>
            <select id="tpl-client" class="select" (change)="tplClient.set(val($event)); tplText.set(svc.templateFor(val($event)))">
              @for (c of clients(); track c.id) {
                <option [value]="c.id" [selected]="c.id === tplClient()">{{ c.name }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="tpl-text">{{ 'invoicing.templates.pattern' | t }}</label>
            <input id="tpl-text" class="input tabular" [value]="tplText()" (input)="tplText.set(val($event))" [class.invalid]="!tplValid()" />
            @if (!tplValid()) {
              <div class="field-error">{{ 'invoicing.templates.err' | t }}</div>
            }
            <div class="mt-1 text-xs text-muted">{{ 'invoicing.templates.tokens' | t }}</div>
          </div>
          <div class="rounded-lg bg-surface-2 border border-line px-3 py-2 text-[13px]">
            {{ 'invoicing.templates.example' | t }}: <span class="tabular font-semibold">{{ tplExample() }}</span>
          </div>
        </div>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="tplOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" [disabled]="!tplValid()" (click)="saveTemplate()">{{ 'common.save' | t }}</button>
        </div>
      </app-modal>

      <app-invoice-editor [(open)]="editorOpen" [kind]="kind()" [draft]="draft()" [defaultClientId]="ctx.single()" (saved)="open($event.id)" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoiceListPage {
  protected readonly ctx = inject(WorkContext);
  protected readonly session = inject(SessionService);
  protected readonly svc = inject(InvoicingService);
  private readonly data = inject(ScopedData);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly openId = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('open'))), { initialValue: null });
  private readonly routeKind = toSignal(this.route.data.pipe(map((d) => d['kind'] as Invoice['kind'])), {
    initialValue: 'sales' as Invoice['kind'],
  });
  protected readonly kind = computed(() => this.routeKind());
  protected readonly preview = viewChild(InvoicePreviewComponent);

  protected readonly statuses = STATUSES;
  protected readonly status = signal('');
  protected readonly partner = signal('');
  protected readonly currency = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly editorOpen = signal(false);
  protected readonly draft = signal<Invoice | null>(null);
  protected readonly clients = this.data.activeClients;

  private readonly partnerById = computed(() => new Map(this.data.partners().map((p) => [p.id, p.name])));
  protected readonly partnerOptions = computed(() => {
    const cid = this.ctx.listClient();
    const want = this.kind() === 'sales' ? 'customer' : 'supplier';
    return this.data.partners().filter((p) => p.kind === want && (cid === 'all' || p.clientId === cid));
  });

  private readonly rows = computed(() => {
    const t = today();
    const cid = this.ctx.listClient();
    const st = this.status();
    const pid = this.partner();
    const cur = this.currency();
    const from = this.from();
    const to = this.to();
    return this.data
      .invoices()
      .filter((i) => i.kind === this.kind() && (cid === 'all' || i.clientId === cid))
      .map((inv) => ({
        inv,
        status: effectiveStatus(inv, t),
        gross: grossOf(inv),
        open: openAmount(inv),
        partner: this.partnerById().get(inv.partnerId) ?? '—',
        client: this.data.client(inv.clientId)?.name ?? '',
      }))
      .filter(
        (r) =>
          (!st || r.status === st) &&
          (!pid || r.inv.partnerId === pid) &&
          (!cur || r.inv.currency === cur) &&
          (!from || r.inv.issueDate >= from) &&
          (!to || r.inv.issueDate <= to),
      );
  });
  protected readonly table = createTable(this.rows, {
    search: (r) => `${r.inv.number} ${r.partner} ${r.client}`,
    sort: {
      number: (r) => r.inv.number,
      partner: (r) => r.partner,
      issue: (r) => r.inv.issueDate,
      due: (r) => r.inv.dueDate,
      gross: (r) => r.gross,
      open: (r) => r.open,
    },
    initialSort: ['issue', 'desc'],
    pageSize: 15,
  });
  protected readonly totals = computed(() => {
    let gross = 0;
    let open = 0;
    for (const r of this.table.filtered()) {
      if (r.status === 'cancelled') continue;
      gross += convert(r.gross, r.inv.currency, 'BAM');
      open += convert(r.open, r.inv.currency, 'BAM');
    }
    return { gross, open };
  });

  protected readonly selected = computed(() => this.data.invoices().find((i) => i.id === this.openId()) ?? null);
  protected readonly selectedStatus = computed(() => {
    const s = this.selected();
    return s ? effectiveStatus(s, today()) : 'draft';
  });
  protected readonly selectedPartner = computed(() => {
    const s = this.selected();
    return s ? `${this.partnerById().get(s.partnerId) ?? ''} · ${this.data.client(s.clientId)?.name ?? ''}` : '';
  });
  protected readonly selectedOpen = computed(() => {
    const s = this.selected();
    return s ? openAmount(s) : 0;
  });

  protected val(e: Event): string {
    return (e.target as HTMLInputElement | HTMLSelectElement).value;
  }
  protected canPay(inv: Invoice): boolean {
    return inv.status === 'issued' || inv.status === 'partially_paid' || inv.status === 'overdue';
  }
  protected open(id: string): void {
    this.router.navigate([], { queryParams: { open: id }, queryParamsHandling: 'merge' });
  }
  protected close(): void {
    this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge' });
  }
  protected newInvoice(): void {
    this.draft.set(null);
    this.editorOpen.set(true);
  }
  protected edit(inv: Invoice): void {
    this.draft.set(inv);
    this.editorOpen.set(true);
  }

  protected issue(inv: Invoice): void {
    const done = this.svc.issue(inv.id);
    if (done) this.toast.success('invoicing.issued', { number: inv.number });
  }

  protected async cancel(inv: Invoice): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: inv.status === 'draft' ? 'invoicing.cancelDraft' : 'invoicing.storno',
      messageKey: inv.status === 'draft' ? 'invoicing.confirmCancelDraft' : 'invoicing.confirmStorno',
      params: { number: inv.number },
      confirmKey: 'common.confirm',
      danger: true,
    });
    if (!ok) return;
    if (this.svc.cancel(inv.id)) this.toast.success('invoicing.cancelled', { number: inv.number });
    else this.toast.error('invoicing.err.cannotCancel');
  }

  protected exportCsv(inv: Invoice): void {
    const rows: (string | number)[][] = [
      ['Broj', 'Opis', 'Količina', 'Cijena', 'Rabat %', 'PDV %', 'Osnovica', 'PDV', 'Ukupno'],
      ...inv.lines.map((l) => {
        const t = invoiceTotals([l]);
        return [inv.number, l.description, l.quantity, csvAmount(l.unitPrice), l.discountPct, l.vatRate, csvAmount(t.net), csvAmount(t.vat), csvAmount(t.gross)];
      }),
    ];
    downloadCsv(`faktura-${inv.number.replace(/[/\\]/g, '-')}.csv`, rows);
  }

  // ----- payment -----
  protected readonly payOpen = signal(false);
  protected readonly paySubmitted = signal(false);
  protected readonly payForm = new FormGroup({
    amount: new FormControl('', { nonNullable: true, validators: Validators.required }),
    date: new FormControl(today(), { nonNullable: true, validators: Validators.required }),
    cashAccount: new FormControl<'2410' | '2430'>('2410', { nonNullable: true }),
  });
  protected readonly payTick = signal(0);
  protected readonly payError = computed(() => {
    this.payTick();
    const v = parseMoney(this.payForm.controls.amount.value);
    if (v === null || v <= 0) return 'invalid';
    return v > this.selectedOpen() ? 'tooHigh' : '';
  });
  protected openPayment(inv: Invoice): void {
    this.payForm.setValue({ amount: (openAmount(inv) / 100).toFixed(2).replace('.', ','), date: today(), cashAccount: '2410' });
    this.payTick.update((n) => n + 1);
    this.paySubmitted.set(false);
    this.payOpen.set(true);
  }
  protected submitPayment(): void {
    this.payTick.update((n) => n + 1);
    this.paySubmitted.set(true);
    const inv = this.selected();
    if (!inv || this.payError()) return;
    const v = this.payForm.getRawValue();
    if (this.svc.recordPayment(inv.id, { amount: parseMoney(v.amount) ?? 0, date: v.date, cashAccount: v.cashAccount })) {
      this.toast.success('invoicing.payment.recorded', { number: inv.number });
      this.payOpen.set(false);
    }
  }

  // ----- numbering template -----
  protected readonly tplOpen = signal(false);
  protected readonly tplClient = signal('');
  protected readonly tplText = signal('');
  protected readonly tplValid = computed(() => validTemplate(this.tplText()));
  protected readonly tplExample = computed(() =>
    formatNumber(this.tplText(), { seq: 12, client: this.tplClient().toUpperCase(), year: today().slice(0, 4) }),
  );
  protected openTemplate(): void {
    const cid = this.ctx.single();
    this.tplClient.set(cid);
    this.tplText.set(this.svc.templateFor(cid));
    this.tplOpen.set(true);
  }
  protected saveTemplate(): void {
    if (!this.tplValid()) return;
    this.svc.setTemplate(this.tplClient(), this.tplText());
    this.tplOpen.set(false);
    this.toast.success('common.saved');
  }
}
