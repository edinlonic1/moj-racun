import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { lastMonths, today } from '../../core/data/dates';
import { monthlyPnl, profitAndLoss } from '../../core/data/ledger';
import { Client } from '../../core/data/models';
import { invoiceTotals } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES, formatMoney } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { downloadBlob, escapeHtml, pct, toCsv } from './client-logic';

/** Scenario 6: client financial overview, CSV export and a print-styled report ("PDF" via the browser print dialog). */
@Component({
  selector: 'app-client-financials-modal',
  imports: [...I18N_PIPES, ModalComponent, NoticeComponent, IconComponent],
  template: `
    <app-modal
      [(open)]="open"
      size="lg"
      [title]="'clients.fin.title' | t"
      [subtitle]="client().name + ' · ' + year"
    >
      <app-notice tone="warning">{{ 'common.demoCalcNotice' | t }}</app-notice>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
        @for (k of kpis(); track k.label) {
          <div class="rounded-lg border border-line p-3">
            <div class="text-xs text-muted">{{ k.label }}</div>
            <div class="mt-1 text-[17px] font-semibold tabular" [class.text-danger]="k.negative">{{ k.value }}</div>
          </div>
        }
      </div>
      <h3 class="text-[13px] font-semibold mt-5 mb-2">{{ 'clients.fin.monthly' | t }}</h3>
      <div class="overflow-x-auto rounded-lg border border-line">
        <table class="table">
          <thead>
            <tr>
              <th>{{ 'common.period' | t }}</th>
              <th class="num">{{ 'clients.detail.revenue' | t }}</th>
              <th class="num">{{ 'clients.detail.expenses' | t }}</th>
              <th class="num">{{ 'clients.detail.profit' | t }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of rows(); track r.month) {
              <tr>
                <td>{{ r.month }}</td>
                <td class="num">{{ r.revenue | money }}</td>
                <td class="num">{{ r.expenses | money }}</td>
                <td class="num" [class.text-danger]="r.profit < 0">{{ r.profit | money }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()">
          <app-icon name="file-spreadsheet" /> {{ 'common.exportCsv' | t }}
        </button>
        <button type="button" class="btn btn-primary" (click)="printReport()">
          <app-icon name="printer" /> {{ 'clients.fin.pdf' | t }}
        </button>
      </div>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClientFinancialsModal {
  readonly open = model(false);
  readonly client = input.required<Client>();

  private readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);
  protected readonly year = today().slice(0, 4);

  private readonly entries = computed(() =>
    this.data.journalEntries().filter((j) => j.clientId === this.client().id),
  );
  private readonly months = lastMonths(Number(today().slice(5, 7)));
  protected readonly rows = computed(() => monthlyPnl(this.entries(), this.months));
  private readonly pnl = computed(() => profitAndLoss(this.entries(), `${this.year}-01-01`, today()));
  private readonly open$ = computed(() => {
    const inv = this.data.invoices().filter((i) => i.clientId === this.client().id);
    const sum = (k: string) =>
      inv
        .filter((i) => i.kind === k && ['issued', 'partially_paid', 'overdue'].includes(i.status))
        .reduce((s, i) => s + invoiceTotals(i.lines).gross - i.paidAmount, 0);
    return { receivables: sum('sales'), payables: sum('purchase') };
  });

  /** Key figures as [label, raw cents or percent text] shared by screen, CSV and print. */
  private readonly figures = computed(() => {
    const p = this.pnl();
    const n = Math.max(1, this.months.length);
    const m = pct(p.profit, p.revenue);
    const er = pct(p.expenses, p.revenue);
    const money = (c: number) => formatMoney(c, this.i18n.lang());
    const t = (k: string) => this.i18n.t('clients.fin.' + k);
    return [
      { label: this.i18n.t('clients.detail.revenue'), value: money(p.revenue), negative: false },
      { label: this.i18n.t('clients.detail.expenses'), value: money(p.expenses), negative: false },
      { label: this.i18n.t('clients.detail.profit'), value: money(p.profit), negative: p.profit < 0 },
      { label: t('margin'), value: m === null ? '—' : `${m}%`, negative: (m ?? 0) < 0 },
      { label: t('costRatio'), value: er === null ? '—' : `${er}%`, negative: false },
      { label: t('avgRevenue'), value: money(Math.round(p.revenue / n)), negative: false },
      { label: t('receivables'), value: money(this.open$().receivables), negative: false },
      { label: t('payables'), value: money(this.open$().payables), negative: false },
    ];
  });
  protected readonly kpis = this.figures;

  protected exportCsv(): void {
    const c = this.client();
    const t = (k: string) => this.i18n.t(k);
    const rows: (string | number)[][] = [
      [c.name, `JIB ${c.jib}`, this.year],
      [],
      [t('common.period'), t('clients.detail.revenue'), t('clients.detail.expenses'), t('clients.detail.profit')],
      ...this.rows().map((r) => [r.month, r.revenue / 100, r.expenses / 100, r.profit / 100]),
      [],
      ...this.figures().map((f) => [f.label, f.value]),
      [],
      [t('common.demoCalcNotice')],
    ];
    downloadBlob(toCsv(rows), `financije-${c.jib}-${this.year}.csv`, 'text/csv;charset=utf-8');
    this.toast.success('clients.fin.csvDone');
  }

  protected printReport(): void {
    const c = this.client();
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) {
      this.toast.error('clients.fin.popupBlocked');
      return;
    }
    const m = (v: number) => escapeHtml(formatMoney(v, this.i18n.lang()));
    const t = (k: string) => escapeHtml(this.i18n.t(k));
    const body = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(c.name)}</title>
<style>body{font:13px/1.5 system-ui,sans-serif;color:#0f172a;margin:32px}h1{font-size:20px;margin:0}h2{font-size:14px;margin:24px 0 8px}
.sub{color:#64748b}table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right}th:first-child,td:first-child{text-align:left}
th{font-size:11px;text-transform:uppercase;color:#64748b}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.k{border:1px solid #e2e8f0;border-radius:8px;padding:8px}
.k b{display:block;font-size:15px}.note{margin-top:28px;font-size:11px;color:#b45309}@media print{body{margin:12mm}}</style></head><body>
<h1>${escapeHtml(c.name)}</h1><div class="sub">JIB ${escapeHtml(c.jib)} · ${t('clients.fin.title')} ${this.year} · MojRačun</div>
<h2>${t('clients.fin.keyFigures')}</h2><div class="grid">${this.figures()
      .map((f) => `<div class="k">${escapeHtml(f.label)}<b>${escapeHtml(f.value)}</b></div>`)
      .join('')}</div>
<h2>${t('clients.fin.monthly')}</h2><table><thead><tr><th>${t('common.period')}</th><th>${t('clients.detail.revenue')}</th><th>${t('clients.detail.expenses')}</th><th>${t('clients.detail.profit')}</th></tr></thead><tbody>${this.rows()
      .map((r) => `<tr><td>${r.month}</td><td>${m(r.revenue)}</td><td>${m(r.expenses)}</td><td>${m(r.profit)}</td></tr>`)
      .join('')}</tbody></table>
<div class="note">${t('common.demoCalcNotice')}</div></body></html>`;
    w.document.write(body);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  }
}
