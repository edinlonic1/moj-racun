import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { today } from '../../core/data/dates';
import { Invoice } from '../../core/data/models';
import { convert } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { ledgerFor } from '../accounting/accounting.logic';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { effectiveStatus, openAmount } from '../invoicing/invoicing.logic';
import { Confidence, accountBalance, canApply, reconciliationSummary, suggestMatches } from './banking.logic';
import { BankingService } from './banking.service';

@Component({
  selector: 'app-reconciliation-page',
  imports: [...I18N_PIPES, PageHeaderComponent, EmptyStateComponent, NoticeComponent, IconComponent, StatusBadgeComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'banking.rec.title' | t" [subtitle]="'banking.rec.subtitle' | t">
        <button type="button" class="btn btn-primary" [disabled]="autoCount() === 0" (click)="autoMatch()">
          <app-icon name="zap" [size]="15" />{{ 'banking.rec.autoMatch' | t: { n: autoCount() } }}
        </button>
      </app-page-header>

      <div class="card mb-4">
        <div class="card-body pt-4 flex flex-wrap items-end gap-3">
          <app-work-filter [showPeriod]="false" />
          <div>
            <label class="label" for="r-acc">{{ 'banking.tx.account' | t }}</label>
            <select id="r-acc" class="select" (change)="accountId.set(val($event)); selectedId.set('')">
              @for (a of accounts(); track a.id) {
                <option [value]="a.id" [selected]="a.id === account()?.id">{{ a.bank.split(' ')[0] }} · {{ a.currency }} · {{ a.iban.slice(-9) }}</option>
              }
            </select>
          </div>
        </div>
      </div>

      @if (account(); as acc) {
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <div class="card p-4"><div class="text-xs text-muted">{{ 'banking.rec.statementBalance' | t }}</div><div class="text-[20px] font-semibold tabular mt-1">{{ summary().statement | money: acc.currency }}</div></div>
          <div class="card p-4"><div class="text-xs text-muted">{{ 'banking.rec.bookBalance' | t }}</div><div class="text-[20px] font-semibold tabular mt-1">{{ summary().book | money }}</div></div>
          <div class="card p-4"><div class="text-xs text-muted">{{ 'banking.rec.unbooked' | t }}</div><div class="text-[20px] font-semibold tabular mt-1">{{ summary().unbooked | money: acc.currency }}</div></div>
          <div class="card p-4" [class.border-success]="summary().unexplained === 0 && acc.currency === 'BAM'">
            <div class="text-xs text-muted">{{ 'banking.rec.unexplained' | t }}</div>
            <div class="text-[20px] font-semibold tabular mt-1" [class.text-success]="summary().unexplained === 0" [class.text-danger]="summary().unexplained !== 0">{{ summary().unexplained | money: acc.currency }}</div>
            @if (summary().unexplained === 0 && acc.currency === 'BAM') {
              <div class="text-xs text-success mt-0.5">{{ 'banking.rec.reconciled' | t }}</div>
            }
          </div>
        </div>
        @if (acc.currency !== 'BAM') {
          <div class="mb-4"><app-notice tone="info">{{ 'banking.rec.foreignNotice' | t }}</app-notice></div>
        }

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div class="card">
            <div class="card-header">
              <div class="card-title">{{ 'banking.rec.transactions' | t }}</div>
              <div class="flex gap-2">
                <button type="button" class="chip" [class.active]="view() === 'unmatched'" (click)="view.set('unmatched')">{{ 'status.transaction.unmatched' | t }} ({{ unmatched().length }})</button>
                <button type="button" class="chip" [class.active]="view() === 'ignored'" (click)="view.set('ignored')">{{ 'status.transaction.ignored' | t }} ({{ ignored().length }})</button>
              </div>
            </div>
            <ul class="divide-y divide-line">
              @for (r of shown(); track r.t.id) {
                <li class="px-5 py-3" [class.bg-accent-soft]="r.t.id === selectedId()">
                  <div class="flex items-start justify-between gap-3 cursor-pointer" tabindex="0" role="button" (click)="select(r.t.id)" (keydown.enter)="select(r.t.id)">
                    <div class="min-w-0">
                      <div class="text-[13px] font-medium truncate">{{ r.t.counterparty }}</div>
                      <div class="text-xs text-muted truncate">{{ r.t.description }}</div>
                      <div class="text-xs text-subtle tabular">{{ r.t.date | date }} · {{ r.t.reference }}</div>
                    </div>
                    <div class="text-right shrink-0">
                      <div class="tabular font-semibold" [class.text-success]="r.t.amount > 0" [class.text-danger]="r.t.amount < 0">{{ r.t.amount > 0 ? '+' : '' }}{{ r.t.amount | money: acc.currency }}</div>
                      @if (r.best; as b) {
                        <span class="badge mt-1" [class]="'badge-' + tone(b.confidence)">{{ 'banking.rec.conf.' + b.confidence | t }}: {{ b.invoice.number }}</span>
                      }
                    </div>
                  </div>
                  <div class="mt-2 flex flex-wrap gap-2">
                    @if (view() === 'unmatched') {
                      @if (r.best) {
                        <button type="button" class="btn btn-primary btn-sm" (click)="match(r.t.id, r.best.invoice.id)"><app-icon name="link-2" [size]="14" />{{ 'banking.rec.match' | t }} {{ r.best.invoice.number }}</button>
                      }
                      @if (r.t.amount < 0) {
                        <button type="button" class="btn btn-secondary btn-sm" (click)="fee(r.t.id)"><app-icon name="landmark" [size]="14" />{{ 'banking.rec.bookFee' | t }}</button>
                      }
                      <button type="button" class="btn btn-ghost btn-sm" (click)="ignore(r.t.id)">{{ 'banking.rec.ignore' | t }}</button>
                    } @else {
                      <button type="button" class="btn btn-secondary btn-sm" (click)="restore(r.t.id)"><app-icon name="rotate-ccw" [size]="14" />{{ 'banking.rec.restore' | t }}</button>
                    }
                  </div>
                </li>
              }
            </ul>
            @if (shown().length === 0) {
              <app-empty icon="check-circle-2" [title]="(view() === 'unmatched' ? 'banking.rec.allMatched' : 'common.noData') | t" />
            }
          </div>

          <div class="card">
            <div class="card-header">
              <div class="card-title">{{ 'banking.rec.openInvoices' | t }}</div>
              @if (selectedTx(); as s) {
                <span class="text-xs text-muted">{{ 'banking.rec.forTx' | t }}: {{ s.counterparty }}</span>
              }
            </div>
            <ul class="divide-y divide-line">
              @for (c of candidates(); track c.inv.id) {
                <li class="px-5 py-3 flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="text-[13px] font-medium tabular">{{ c.inv.number }}</div>
                    <div class="text-xs text-muted truncate">{{ c.partner }} · {{ 'invoicing.dueDate' | t }} {{ c.inv.dueDate | date }}</div>
                  </div>
                  <div class="flex items-center gap-3 shrink-0">
                    @if (c.confidence) {
                      <span class="badge" [class]="'badge-' + tone(c.confidence)">{{ 'banking.rec.conf.' + c.confidence | t }}</span>
                    }
                    <app-status domain="invoice" [value]="c.status" />
                    <div class="text-right tabular">
                      <div class="font-semibold">{{ c.open | money: c.inv.currency }}</div>
                      <div class="text-[11px] text-subtle">{{ c.inv.kind === 'sales' ? ('banking.rec.sales' | t) : ('banking.rec.purchase' | t) }}</div>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" [disabled]="!c.applicable" (click)="match(selectedId(), c.inv.id)">{{ 'banking.rec.match' | t }}</button>
                  </div>
                </li>
              }
            </ul>
            @if (candidates().length === 0) {
              <app-empty icon="receipt" [title]="'banking.rec.noInvoices' | t" />
            }
          </div>
        </div>
      } @else {
        <div class="card"><app-empty icon="landmark" [title]="'banking.rec.noAccount' | t" /></div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReconciliationPage {
  private readonly data = inject(ScopedData);
  private readonly ctx = inject(WorkContext);
  private readonly svc = inject(BankingService);
  private readonly toast = inject(ToastService);

  protected readonly accountId = signal('');
  protected readonly selectedId = signal('');
  protected readonly view = signal<'unmatched' | 'ignored'>('unmatched');

  protected readonly accounts = computed(() => this.data.bankAccounts().filter((a) => a.clientId === this.ctx.single()));
  protected readonly account = computed(() => this.accounts().find((a) => a.id === this.accountId()) ?? this.accounts()[0]);
  private readonly txs = computed(() => this.data.bankTransactions().filter((t) => t.bankAccountId === this.account()?.id));
  private readonly invoices = computed(() => this.data.invoices().filter((i) => i.clientId === this.ctx.single()));

  protected readonly unmatched = computed(() => this.txs().filter((t) => t.status === 'unmatched'));
  protected readonly ignored = computed(() => this.txs().filter((t) => t.status === 'ignored'));

  protected readonly summary = computed(() => {
    const acc = this.account();
    if (!acc) return { statement: 0, book: 0, unbooked: 0, unexplained: 0 };
    const statement = accountBalance(acc, this.txs());
    const entries = this.data.journalEntries().filter((e) => e.clientId === acc.clientId);
    const book = ledgerFor(entries, { code: '2410', nature: 'debit' }).closing;
    const r = reconciliationSummary(statement, acc.currency === 'BAM' ? book : convert(book, 'BAM', acc.currency), this.txs());
    return { statement, book, unbooked: r.unbooked, unexplained: r.unexplained };
  });

  protected readonly shown = computed(() => {
    const acc = this.account();
    const list = this.view() === 'unmatched' ? this.unmatched() : this.ignored();
    return list
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((t) => ({ t, best: acc ? suggestMatches(t, acc, this.invoices())[0] : undefined }));
  });
  protected readonly autoCount = computed(() => {
    const acc = this.account();
    return acc ? this.unmatched().filter((t) => suggestMatches(t, acc, this.invoices())[0]?.confidence === 'high').length : 0;
  });
  protected readonly selectedTx = computed(() => this.txs().find((t) => t.id === this.selectedId()) ?? null);

  protected readonly candidates = computed(() => {
    const acc = this.account();
    const tx = this.selectedTx();
    const t = today();
    const sugg = new Map((acc && tx ? suggestMatches(tx, acc, this.invoices()) : []).map((s) => [s.invoice.id, s.confidence]));
    const rank: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };
    const partners = new Map(this.data.partners().map((p) => [p.id, p.name]));
    return this.invoices()
      .filter((i) => (i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue') && (!tx || (tx.amount > 0) === (i.kind === 'sales')))
      .map((inv) => ({
        inv,
        confidence: sugg.get(inv.id),
        applicable: !!(acc && tx && canApply(tx, acc, inv)),
        open: openAmount(inv),
        status: effectiveStatus(inv, t),
        partner: partners.get(inv.partnerId) ?? '',
      }))
      .sort((a, b) => (a.confidence ? rank[a.confidence] : 3) - (b.confidence ? rank[b.confidence] : 3) || a.inv.dueDate.localeCompare(b.inv.dueDate));
  });

  protected val(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }
  protected tone(c: Confidence): string {
    return c === 'high' ? 'success' : c === 'medium' ? 'info' : 'warning';
  }
  protected select(id: string): void {
    this.selectedId.update((s) => (s === id ? '' : id));
  }
  protected match(txId: string, invoiceId: string): void {
    if (!txId) return;
    const inv: Invoice | undefined = this.invoices().find((i) => i.id === invoiceId);
    if (this.svc.match(txId, invoiceId)) {
      this.selectedId.set('');
      this.toast.success('banking.rec.matched', { number: inv?.number ?? '' });
    } else this.toast.error('banking.rec.err.cannotMatch');
  }
  protected fee(txId: string): void {
    if (this.svc.bookFee(txId)) this.toast.success('banking.rec.feeBooked');
  }
  protected ignore(txId: string): void {
    this.svc.ignore(txId);
    this.toast.info('banking.rec.ignored');
  }
  protected restore(txId: string): void {
    this.svc.restore(txId);
  }
  protected autoMatch(): void {
    const n = this.svc.autoMatch(this.ctx.single());
    this.toast.success('banking.rec.autoDone', { n });
  }
}
