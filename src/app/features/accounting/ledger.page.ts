import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { EmptyStateComponent, KpiComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { IconComponent } from '../../shared/ui/icon';
import {
  PaginationComponent,
  SearchInputComponent,
  SortHeaderComponent,
  createTable,
} from '../../shared/ui/table';
import { AccountPickerComponent } from './account-picker';
import { ledgerFor, trialBalance } from './accounting.logic';
import { csvAmount, downloadCsv } from './export-util';
import { sourceLink } from './source-link';
import { WorkContext } from './work-context';
import { WorkFilterComponent } from './work-filter';

@Component({
  selector: 'app-ledger-page',
  imports: [
    ...I18N_PIPES,
    RouterLink,
    PageHeaderComponent,
    KpiComponent,
    EmptyStateComponent,
    IconComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    WorkFilterComponent,
    AccountPickerComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'accounting.ledger.title' | t" [subtitle]="'accounting.ledger.subtitle' | t">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()">
          <app-icon name="download" [size]="15" />{{ 'common.exportCsv' | t }}
        </button>
      </app-page-header>

      <div class="card mb-4"><div class="card-body pt-4"><app-work-filter /></div></div>

      <div class="tabs mb-4" role="tablist">
        <button type="button" role="tab" class="tab" [class.active]="mode() === 'overview'" (click)="mode.set('overview')">
          {{ 'accounting.ledger.overview' | t }}
        </button>
        <button type="button" role="tab" class="tab" [class.active]="mode() === 'card'" (click)="mode.set('card')">
          {{ 'accounting.ledger.card' | t }}
        </button>
      </div>

      @if (mode() === 'overview') {
        <div class="card">
          <div class="p-4 border-b border-line max-w-sm">
            <app-search-input [placeholder]="'accounting.searchAccount' | t" [value]="ov.query()" (valueChange)="ov.setQuery($event)" />
          </div>
          <div class="overflow-x-auto">
            <table class="table">
              <thead>
                <tr>
                  <th><app-sort-header key="code" [table]="ov">{{ 'accounting.code' | t }}</app-sort-header></th>
                  <th><app-sort-header key="name" [table]="ov">{{ 'common.name' | t }}</app-sort-header></th>
                  <th class="num"><app-sort-header key="debit" [table]="ov">{{ 'common.debit' | t }}</app-sort-header></th>
                  <th class="num"><app-sort-header key="credit" [table]="ov">{{ 'common.credit' | t }}</app-sort-header></th>
                  <th class="num"><app-sort-header key="bal" [table]="ov">{{ 'common.balance' | t }}</app-sort-header></th>
                </tr>
              </thead>
              <tbody>
                @for (r of ov.rows(); track r.code) {
                  <tr class="cursor-pointer" (click)="openCard(r.code)">
                    <td class="tabular font-medium">{{ r.code }}</td>
                    <td>{{ r.name }}</td>
                    <td class="num">{{ r.debit | money }}</td>
                    <td class="num">{{ r.credit | money }}</td>
                    <td class="num font-medium" [class.text-danger]="r.bal < 0">
                      {{ r.bal | money }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (ov.total() === 0) {
            <app-empty icon="book-open" [title]="'common.noData' | t" [message]="'accounting.noPostings' | t" />
          }
          <app-pagination [page]="ov.page()" [pageCount]="ov.pageCount()" [total]="ov.total()" [pageSize]="ov.pageSize()" (pageChange)="ov.page.set($event)" />
        </div>
      } @else {
        <div class="card mb-4"><div class="card-body pt-4 max-w-xl">
          <label class="label">{{ 'accounting.account' | t }}</label>
          <app-account-picker [value]="code()" (valueChange)="code.set($event)" />
        </div></div>
        @if (!account()) {
          <div class="card"><app-empty icon="book-open" [title]="'accounting.ledger.pickAccount' | t" /></div>
        } @else {
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <app-kpi [label]="'accounting.opening' | t" [value]="card().opening | money" tone="neutral" />
            <app-kpi [label]="'accounting.turnoverDebit' | t" [value]="card().debit | money" tone="info" />
            <app-kpi [label]="'accounting.turnoverCredit' | t" [value]="card().credit | money" tone="warning" />
            <app-kpi [label]="'accounting.closing' | t" [value]="card().closing | money" tone="accent" />
          </div>
          <div class="card">
            <div class="p-4 border-b border-line max-w-sm">
              <app-search-input [placeholder]="'common.search' | t" [value]="lt.query()" (valueChange)="lt.setQuery($event)" />
            </div>
            <div class="overflow-x-auto">
              <table class="table">
                <thead>
                  <tr>
                    <th>{{ 'common.date' | t }}</th>
                    <th>{{ 'accounting.entryNo' | t }}</th>
                    <th>{{ 'common.description' | t }}</th>
                    <th>{{ 'accounting.sourceDoc' | t }}</th>
                    <th class="num">{{ 'common.debit' | t }}</th>
                    <th class="num">{{ 'common.credit' | t }}</th>
                    <th class="num">{{ 'common.balance' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr class="bg-surface-2 font-medium">
                    <td colspan="6">{{ 'accounting.opening' | t }}</td>
                    <td class="num">{{ card().opening | money }}</td>
                  </tr>
                  @for (r of lt.rows(); track $index) {
                    <tr>
                      <td class="tabular whitespace-nowrap">{{ r.entry.date | date }}</td>
                      <td>
                        <a class="text-accent hover:underline tabular" routerLink="/accounting/journal" [queryParams]="{ open: r.entry.id }">{{ r.entry.number }}</a>
                      </td>
                      <td class="max-w-80 truncate" [title]="r.line.description || r.entry.description">{{ r.line.description || r.entry.description }}</td>
                      <td>
                        @if (link(r.entry.source); as l) {
                          <a class="text-accent hover:underline" [routerLink]="l.url" [queryParams]="l.query">{{ 'accounting.source.' + r.entry.source.type | t }}</a>
                        } @else {
                          <span class="text-muted">{{ 'accounting.source.' + r.entry.source.type | t }}</span>
                        }
                      </td>
                      <td class="num">{{ r.line.debit ? (r.line.debit | money) : '' }}</td>
                      <td class="num">{{ r.line.credit ? (r.line.credit | money) : '' }}</td>
                      <td class="num font-medium" [class.text-danger]="r.balance < 0">{{ r.balance | money }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="font-semibold bg-surface-2">
                    <td colspan="4">{{ 'common.total' | t }}</td>
                    <td class="num">{{ card().debit | money }}</td>
                    <td class="num">{{ card().credit | money }}</td>
                    <td class="num">{{ card().closing | money }}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            @if (lt.total() === 0) {
              <app-empty icon="book-open" [title]="'common.noData' | t" [message]="'accounting.noPostings' | t" />
            }
            <app-pagination [page]="lt.page()" [pageCount]="lt.pageCount()" [total]="lt.total()" [pageSize]="lt.pageSize()" (pageChange)="lt.page.set($event)" />
          </div>
        }
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LedgerPage {
  private readonly data = inject(ScopedData);
  private readonly ctx = inject(WorkContext);
  private readonly i18n = inject(I18nService);
  protected readonly mode = signal<'overview' | 'card'>('overview');
  protected readonly code = signal('2410');

  private readonly entries = computed(() =>
    this.data.journalEntries().filter((e) => e.clientId === this.ctx.single()),
  );
  protected readonly account = computed(() => this.data.accounts().find((a) => a.code === this.code()));
  protected readonly card = computed(() => {
    const a = this.account();
    const p = this.ctx.period();
    return a
      ? ledgerFor(this.entries(), a, p.from, p.to)
      : { opening: 0, rows: [], debit: 0, credit: 0, closing: 0 };
  });
  private readonly cardRows = computed(() => this.card().rows);
  protected readonly lt = createTable(this.cardRows, {
    search: (r) => `${r.entry.number} ${r.line.description} ${r.entry.description}`,
    pageSize: 25,
  });

  private readonly overviewRows = computed(() => {
    const p = this.ctx.period();
    const nameOf = (c: string) => {
      const a = this.data.accounts().find((x) => x.code === c);
      return a ? this.i18n.text(a.name) : c;
    };
    return trialBalance(this.entries(), p.from, p.to).map((r) => ({
      code: r.code,
      name: nameOf(r.code),
      debit: r.turnDebit,
      credit: r.turnCredit,
      bal: this.data.accounts().find((x) => x.code === r.code)?.nature === 'credit'
        ? r.closeCredit - r.closeDebit
        : r.closeDebit - r.closeCredit,
    }));
  });
  protected readonly ov = createTable(this.overviewRows, {
    search: (r) => `${r.code} ${r.name}`,
    sort: { code: (r) => r.code, name: (r) => r.name, debit: (r) => r.debit, credit: (r) => r.credit, bal: (r) => r.bal },
    pageSize: 20,
    initialSort: ['code', 'asc'],
  });

  protected link(s: Parameters<typeof sourceLink>[0]) {
    return sourceLink(s, this.data.invoices());
  }
  protected openCard(code: string): void {
    this.code.set(code);
    this.mode.set('card');
  }
  protected exportCsv(): void {
    const rows: (string | number)[][] = [];
    if (this.mode() === 'card') {
      rows.push(['Datum', 'Nalog', 'Opis', 'Duguje', 'Potražuje', 'Saldo']);
      for (const r of this.card().rows)
        rows.push([r.entry.date, r.entry.number, r.line.description || r.entry.description, csvAmount(r.line.debit), csvAmount(r.line.credit), csvAmount(r.balance)]);
    } else {
      rows.push(['Konto', 'Naziv', 'Duguje', 'Potražuje', 'Saldo']);
      for (const r of this.overviewRows()) rows.push([r.code, r.name, csvAmount(r.debit), csvAmount(r.credit), csvAmount(r.bal)]);
    }
    downloadCsv(`glavna-knjiga-${this.code()}.csv`, rows);
  }
}
