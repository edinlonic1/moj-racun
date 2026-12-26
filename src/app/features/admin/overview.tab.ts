import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES, formatMoney } from '../../core/i18n/pipes';
import { BarChartComponent, DonutChartComponent } from '../../shared/charts/charts';
import { KpiComponent } from '../../shared/ui/primitives';
import { FirmStats } from './firm-stats';
import { PLAN_ORDER, formatMb } from './plans';

@Component({
  selector: 'app-admin-overview',
  imports: [KpiComponent, BarChartComponent, DonutChartComponent, ...I18N_PIPES],
  template: `
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <app-kpi [label]="'admin.kpi.firms' | t" [value]="totals().firms" icon="building-2" link="/admin/firms" />
      <app-kpi [label]="'admin.kpi.active' | t" [value]="totals().active" icon="check-circle-2" tone="success" />
      <app-kpi [label]="'admin.kpi.trials' | t" [value]="totals().trial" icon="clock" tone="info" />
      <app-kpi [label]="'admin.kpi.pastDue' | t" [value]="totals().pastDue" icon="circle-alert" tone="danger" />
      <app-kpi [label]="'admin.kpi.mrr' | t" [value]="mrrLabel()" icon="coins" tone="success" [hint]="'admin.kpi.mrrHint' | t" />
      <app-kpi [label]="'admin.kpi.clients' | t" [value]="totals().clients" icon="users" />
      <app-kpi [label]="'admin.kpi.employees' | t" [value]="totals().employees" icon="user" tone="neutral" [hint]="storage()" />
      <app-kpi [label]="'admin.kpi.ai' | t" [value]="totals().aiUsed + ' / ' + totals().aiLimit" icon="sparkles" tone="info" />
    </div>
    <div class="mt-5 grid gap-5 lg:grid-cols-2">
      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'admin.chart.mrrByPlan' | t }}</h2></div>
        <div class="card-body"><app-donut-chart [items]="mrrByPlan()" [fmt]="fmtMoney" [ariaLabel]="'admin.chart.mrrByPlan' | t" /></div>
      </section>
      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'admin.chart.clientsPerFirm' | t }}</h2></div>
        <div class="card-body">
          <app-bar-chart [labels]="firmNames()" [series]="clientSeries()" [height]="220" [ariaLabel]="'admin.chart.clientsPerFirm' | t" />
        </div>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewTab {
  private readonly stats = inject(FirmStats);
  private readonly i18n = inject(I18nService);
  protected readonly totals = this.stats.totals;
  protected readonly fmtMoney = (v: number) => formatMoney(v, this.i18n.lang());
  protected readonly mrrLabel = computed(() => formatMoney(this.totals().mrr, this.i18n.lang()));
  protected readonly storage = computed(() => `${this.i18n.t('admin.kpi.storage')}: ${formatMb(this.totals().storageMb)}`);
  protected readonly mrrByPlan = computed(() =>
    PLAN_ORDER.map((p) => ({
      label: this.i18n.t('enums.plan.' + p),
      value: this.stats.rows().filter((r) => r.office.plan === p).reduce((a, r) => a + r.mrr, 0),
    })).filter((x) => x.value > 0),
  );
  protected readonly firmNames = computed(() => this.stats.rows().map((r) => r.office.name.replace(/ d\.o\.o\.$/, '')));
  protected readonly clientSeries = computed(() => [
    { name: this.i18n.t('admin.kpi.clients'), values: this.stats.rows().map((r) => r.clients) },
  ]);
}
