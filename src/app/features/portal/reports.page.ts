import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { lastMonths, monthName } from '../../core/data/dates';
import { monthlyPnl } from '../../core/data/ledger';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES, formatMoney } from '../../core/i18n/pipes';
import { CHARTS } from '../../shared/charts/charts';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, NoticeComponent } from '../../shared/ui/primitives';
import { PortalService } from './portal.service';

@Component({
  selector: 'app-portal-reports',
  imports: [...I18N_PIPES, ...CHARTS, IconComponent, EmptyStateComponent, NoticeComponent],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3 mb-4">
      <div><h1 class="text-2xl font-semibold tracking-tight">{{ 'portal.reports.title' | t }}</h1>
        <p class="text-[13.5px] text-muted mt-1">{{ 'portal.reports.subtitle' | t: { year: p.year } }}</p></div>
      @if (p.canSeeFinance()) {
        <button type="button" class="btn btn-secondary h-10 print:hidden" (click)="print()"><app-icon name="printer" /> {{ 'common.print' | t }}</button>
      }
    </div>
    @if (!p.canSeeFinance()) {
      <div class="card rounded-2xl"><app-empty icon="lock" [title]="'portal.reports.locked' | t" [message]="'portal.reports.lockedHint' | t" /></div>
    } @else {
      <app-notice tone="warning">{{ 'portal.reports.demoNotice' | t }}</app-notice>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
        <div class="card rounded-2xl p-4"><div class="text-xs text-muted">{{ 'portal.reports.revenue' | t }}</div><div class="text-xl font-semibold tabular mt-1">{{ p.pnl().revenue | money }}</div></div>
        <div class="card rounded-2xl p-4"><div class="text-xs text-muted">{{ 'portal.reports.expenses' | t }}</div><div class="text-xl font-semibold tabular mt-1">{{ p.pnl().expenses | money }}</div></div>
        <div class="card rounded-2xl p-4"><div class="text-xs text-muted">{{ 'portal.reports.profit' | t }}</div>
          <div class="text-xl font-semibold tabular mt-1" [class.text-danger]="p.pnl().profit < 0" [class.text-success]="p.pnl().profit >= 0">{{ p.pnl().profit | money }}</div></div>
        <div class="card rounded-2xl p-4"><div class="text-xs text-muted">{{ 'portal.reports.margin' | t }}</div><div class="text-xl font-semibold tabular mt-1">{{ margin() | num: 1 }}%</div></div>
      </div>
      <section class="card rounded-2xl mt-4">
        <div class="card-header"><h2 class="card-title">{{ 'portal.reports.monthly' | t }}</h2></div>
        <div class="card-body">
          <app-bar-chart [labels]="labels()" [series]="series()" [fmt]="fmt" [fmtAxis]="fmtAxis" [height]="220" [ariaLabel]="'portal.reports.monthly' | t" />
        </div>
      </section>
      <section class="card rounded-2xl mt-4">
        <div class="card-header"><h2 class="card-title">{{ 'portal.reports.balance' | t }}</h2></div>
        <dl class="divide-y divide-line text-[13.5px]">
          <div class="flex justify-between px-4 py-3"><dt>{{ 'portal.reports.bank' | t }}</dt><dd class="tabular font-medium">{{ p.bankBalance() | money }}</dd></div>
          <div class="flex justify-between px-4 py-3"><dt>{{ 'portal.reports.receivables' | t }}</dt><dd class="tabular font-medium">{{ p.receivables() | money }}</dd></div>
          <div class="flex justify-between px-4 py-3"><dt>{{ 'portal.reports.payables' | t }}</dt><dd class="tabular font-medium">{{ p.payables() | money }}</dd></div>
          <div class="flex justify-between px-4 py-3 font-semibold"><dt>{{ 'portal.reports.net' | t }}</dt><dd class="tabular">{{ p.bankBalance() + p.receivables() - p.payables() | money }}</dd></div>
        </dl>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalReportsPage {
  protected readonly p = inject(PortalService);
  private readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);
  private readonly months = lastMonths(6);
  private readonly monthly = computed(() => monthlyPnl(this.data.journalEntries(), this.months));
  protected readonly labels = computed(() => this.months.map((m) => monthName(m, this.i18n.lang(), true)));
  protected readonly series = computed(() => [
    { name: this.i18n.t('portal.reports.revenue'), values: this.monthly().map((m) => m.revenue / 100) },
    { name: this.i18n.t('portal.reports.expenses'), values: this.monthly().map((m) => m.expenses / 100), slot: 2 },
  ]);
  protected readonly margin = computed(() => {
    const r = this.p.pnl();
    return r.revenue ? (r.profit / r.revenue) * 100 : 0;
  });
  protected readonly fmt = (v: number) => formatMoney(Math.round(v * 100), this.i18n.lang());
  protected readonly fmtAxis = (v: number) => formatMoney(Math.round(v * 100), this.i18n.lang(), 'BAM', true);
  protected print(): void {
    window.print();
  }
}
