import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Invoice } from '../../core/data/models';
import { invoiceTotals, lineTotals } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { EmptyStateComponent, ModalComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, createTable } from '../../shared/ui/table';

const STATUSES: Invoice['status'][] = ['issued', 'partially_paid', 'paid', 'overdue'];

@Component({
  selector: 'app-portal-invoices',
  imports: [...I18N_PIPES, EmptyStateComponent, ModalComponent, StatusBadgeComponent, PaginationComponent, SearchInputComponent],
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">{{ 'portal.invoices.title' | t }}</h1>
    <p class="text-[13.5px] text-muted mt-1 mb-4">{{ 'portal.invoices.subtitle' | t }}</p>
    <div class="flex flex-wrap gap-2 mb-3">
      @for (k of kinds; track k) {
        <button type="button" class="chip" [class.active]="kind() === k" (click)="setKind(k)">{{ 'portal.invoices.kind.' + k | t }}</button>
      }
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-[1fr_200px] gap-2 mb-3">
      <app-search-input [value]="table.query()" [placeholder]="'portal.invoices.search' | t" (valueChange)="table.setQuery($event)" />
      <select class="select" [value]="status()" (change)="status.set($any($event.target).value); table.page.set(1)" [attr.aria-label]="'common.status' | t">
        <option value="">{{ 'common.all' | t }}</option>
        @for (s of statuses; track s) { <option [value]="s">{{ 'status.invoice.' + s | t }}</option> }
      </select>
    </div>
    <div class="card rounded-2xl">
      <ul>
        @for (i of table.rows(); track i.id) {
          <li>
            <button type="button" class="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-2 border-b border-line last:border-0 cursor-pointer" (click)="selected.set(i)">
              <div class="flex-1 min-w-0">
                <div class="text-[13.5px] font-medium truncate">{{ i.number }} · {{ data.partnerName(i.partnerId) }}</div>
                <div class="text-xs text-muted">{{ i.issueDate | date }} → {{ i.dueDate | date }}</div>
              </div>
              <div class="text-right shrink-0">
                <div class="text-[13.5px] font-semibold tabular">{{ gross(i) | money: i.currency }}</div>
                <app-status domain="invoice" [value]="i.status" />
              </div>
            </button>
          </li>
        } @empty { <app-empty icon="receipt" [title]="'portal.invoices.empty' | t" [message]="'common.noResults' | t" /> }
      </ul>
      <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
    </div>

    <app-modal [open]="!!selected()" (openChange)="!$event && selected.set(null)" size="md" [title]="selected()?.number ?? ''" [subtitle]="selected() ? data.partnerName(selected()!.partnerId) : ''">
      @if (selected(); as i) {
        <div class="flex flex-wrap items-center gap-3 mb-3 text-[13px]">
          <app-status domain="invoice" [value]="i.status" />
          <span class="text-muted">{{ i.issueDate | date }} → {{ i.dueDate | date }}</span>
        </div>
        <div class="overflow-x-auto">
        <table class="table">
          <thead><tr><th>{{ 'common.description' | t }}</th><th class="num">{{ 'portal.invoices.qty' | t }}</th><th class="num">{{ 'common.amount' | t }}</th></tr></thead>
          <tbody>
            @for (l of i.lines; track $index) {
              <tr><td>{{ l.description }} <span class="text-subtle text-xs">({{ l.vatRate }}% PDV)</span></td><td class="num">{{ l.quantity | num }}</td><td class="num">{{ lineGross(l) | money: i.currency }}</td></tr>
            }
          </tbody>
        </table>
        </div>
        <dl class="mt-4 ml-auto max-w-[260px] space-y-1 text-[13px]">
          <div class="flex justify-between"><dt class="text-muted">{{ 'portal.invoices.net' | t }}</dt><dd class="tabular">{{ totals(i).net | money: i.currency }}</dd></div>
          <div class="flex justify-between"><dt class="text-muted">PDV</dt><dd class="tabular">{{ totals(i).vat | money: i.currency }}</dd></div>
          <div class="flex justify-between font-semibold border-t border-line pt-1"><dt>{{ 'common.total' | t }}</dt><dd class="tabular">{{ totals(i).gross | money: i.currency }}</dd></div>
          @if (i.paidAmount) { <div class="flex justify-between"><dt class="text-muted">{{ 'portal.invoices.paid' | t }}</dt><dd class="tabular">{{ i.paidAmount | money: i.currency }}</dd></div> }
        </dl>
      }
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalInvoicesPage {
  protected readonly data = inject(ScopedData);
  protected readonly kinds: Invoice['kind'][] = ['sales', 'purchase'];
  protected readonly statuses = STATUSES;
  protected readonly kind = signal<Invoice['kind']>('sales');
  protected readonly status = signal('');
  protected readonly selected = signal<Invoice | null>(null);
  private readonly rows = computed(() =>
    this.data.invoices().filter((i) => i.kind === this.kind() && i.status !== 'draft' && i.status !== 'cancelled' && (!this.status() || i.status === this.status())),
  );
  protected readonly table = createTable<Invoice>(this.rows, {
    search: (i) => i.number + ' ' + this.data.partnerName(i.partnerId),
    pageSize: 8,
    initialSort: ['date', 'desc'],
    sort: { date: (i) => i.issueDate },
  });
  protected setKind(k: Invoice['kind']): void {
    this.kind.set(k);
    this.table.page.set(1);
  }
  protected totals(i: Invoice) {
    return invoiceTotals(i.lines);
  }
  protected gross(i: Invoice): number {
    return invoiceTotals(i.lines).gross;
  }
  protected lineGross(l: Invoice['lines'][number]): number {
    return lineTotals(l).gross;
  }
}
