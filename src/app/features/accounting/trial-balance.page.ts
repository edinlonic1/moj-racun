import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { sumTrial, trialBalance, trialBalanced } from './accounting.logic';
import { csvAmount, downloadCsv, printElement } from './export-util';
import { WorkContext } from './work-context';
import { WorkFilterComponent } from './work-filter';

@Component({
  selector: 'app-trial-balance-page',
  imports: [...I18N_PIPES, PageHeaderComponent, EmptyStateComponent, IconComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'accounting.tb.title' | t" [subtitle]="'accounting.tb.subtitle' | t">
        <button type="button" class="btn btn-secondary" (click)="print(sheet)">
          <app-icon name="printer" [size]="15" />{{ 'common.print' | t }}
        </button>
        <button type="button" class="btn btn-secondary" (click)="exportCsv()">
          <app-icon name="download" [size]="15" />{{ 'common.exportCsv' | t }}
        </button>
      </app-page-header>
      <div class="card mb-4"><div class="card-body pt-4"><app-work-filter /></div></div>

      <div class="card" #sheet>
        <div class="card-header">
          <div>
            <div class="card-title">{{ clientName() }}</div>
            <div class="text-xs text-muted">{{ period().from | date }} – {{ period().to | date }}</div>
          </div>
          @if (groups().length) {
            @if (ok()) {
              <span class="badge badge-success"><app-icon name="check-circle-2" [size]="13" />{{ 'accounting.tb.balanced' | t }}</span>
            } @else {
              <span class="badge badge-danger"><app-icon name="x-circle" [size]="13" />{{ 'accounting.tb.unbalanced' | t }}</span>
            }
          }
        </div>
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th rowspan="2">{{ 'accounting.code' | t }}</th>
                <th rowspan="2">{{ 'common.name' | t }}</th>
                <th colspan="2" class="text-center">{{ 'accounting.opening' | t }}</th>
                <th colspan="2" class="text-center">{{ 'accounting.tb.turnover' | t }}</th>
                <th colspan="2" class="text-center">{{ 'accounting.closing' | t }}</th>
              </tr>
              <tr>
                @for (i of [0, 1, 2]; track i) {
                  <th class="num">{{ 'common.debit' | t }}</th>
                  <th class="num">{{ 'common.credit' | t }}</th>
                }
              </tr>
            </thead>
            @for (g of groups(); track g.cls) {
              <tbody>
                <tr class="bg-surface-2 font-semibold">
                  <td colspan="8">{{ 'accounting.tb.class' | t }} {{ g.cls }} – {{ 'accounting.tb.classes.' + g.cls | t }}</td>
                </tr>
                @for (r of g.rows; track r.code) {
                  <tr>
                    <td class="tabular">{{ r.code }}</td>
                    <td>{{ name(r.code) }}</td>
                    <td class="num">{{ r.openDebit ? (r.openDebit | money) : '' }}</td>
                    <td class="num">{{ r.openCredit ? (r.openCredit | money) : '' }}</td>
                    <td class="num">{{ r.turnDebit ? (r.turnDebit | money) : '' }}</td>
                    <td class="num">{{ r.turnCredit ? (r.turnCredit | money) : '' }}</td>
                    <td class="num">{{ r.closeDebit ? (r.closeDebit | money) : '' }}</td>
                    <td class="num">{{ r.closeCredit ? (r.closeCredit | money) : '' }}</td>
                  </tr>
                }
                <tr class="font-medium">
                  <td colspan="2" class="text-right text-muted">{{ 'accounting.tb.subtotal' | t }} {{ g.cls }}</td>
                  <td class="num">{{ g.sum.openDebit | money }}</td>
                  <td class="num">{{ g.sum.openCredit | money }}</td>
                  <td class="num">{{ g.sum.turnDebit | money }}</td>
                  <td class="num">{{ g.sum.turnCredit | money }}</td>
                  <td class="num">{{ g.sum.closeDebit | money }}</td>
                  <td class="num">{{ g.sum.closeCredit | money }}</td>
                </tr>
              </tbody>
            }
            <tfoot>
              <tr class="font-bold bg-surface-3">
                <td colspan="2">{{ 'accounting.tb.grandTotal' | t }}</td>
                <td class="num">{{ total().openDebit | money }}</td>
                <td class="num">{{ total().openCredit | money }}</td>
                <td class="num">{{ total().turnDebit | money }}</td>
                <td class="num">{{ total().turnCredit | money }}</td>
                <td class="num">{{ total().closeDebit | money }}</td>
                <td class="num">{{ total().closeCredit | money }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        @if (groups().length === 0) {
          <app-empty icon="book-open" [title]="'common.noData' | t" [message]="'accounting.noPostings' | t" />
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrialBalancePage {
  private readonly data = inject(ScopedData);
  private readonly ctx = inject(WorkContext);
  private readonly i18n = inject(I18nService);

  protected readonly period = this.ctx.period;
  protected readonly clientName = computed(() => this.data.client(this.ctx.single())?.name ?? '');
  private readonly rows = computed(() => {
    const p = this.ctx.period();
    const entries = this.data.journalEntries().filter((e) => e.clientId === this.ctx.single());
    return trialBalance(entries, p.from, p.to);
  });
  protected readonly total = computed(() => sumTrial(this.rows()));
  protected readonly ok = computed(() => trialBalanced(this.total()));
  protected readonly groups = computed(() => {
    const by = new Map<string, ReturnType<typeof trialBalance>>();
    for (const r of this.rows()) by.set(r.code[0], [...(by.get(r.code[0]) ?? []), r]);
    return [...by.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([cls, rows]) => ({ cls, rows, sum: sumTrial(rows) }));
  });

  protected name(code: string): string {
    const a = this.data.accounts().find((x) => x.code === code);
    return a ? this.i18n.text(a.name) : '';
  }
  protected print(el: HTMLElement): void {
    printElement(el, `${this.i18n.t('accounting.tb.title')} – ${this.clientName()}`);
  }
  protected exportCsv(): void {
    const rows: (string | number)[][] = [
      ['Konto', 'Naziv', 'Poč. duguje', 'Poč. potražuje', 'Promet duguje', 'Promet potražuje', 'Saldo duguje', 'Saldo potražuje'],
      ...this.rows().map((r) => [r.code, this.name(r.code), csvAmount(r.openDebit), csvAmount(r.openCredit), csvAmount(r.turnDebit), csvAmount(r.turnCredit), csvAmount(r.closeDebit), csvAmount(r.closeCredit)]),
    ];
    const t = this.total();
    rows.push(['', 'UKUPNO', csvAmount(t.openDebit), csvAmount(t.openCredit), csvAmount(t.turnDebit), csvAmount(t.turnCredit), csvAmount(t.closeDebit), csvAmount(t.closeCredit)]);
    downloadCsv(`bruto-bilans-${this.ctx.period().from}_${this.ctx.period().to}.csv`, rows);
  }
}
