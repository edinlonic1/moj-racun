import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { FirmStats } from './firm-stats';
import { PLANS, formatMb } from './plans';

@Component({
  selector: 'app-admin-usage',
  imports: [StatusBadgeComponent, ...I18N_PIPES],
  template: `
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
      @for (r of stats.rows(); track r.office.id) {
        <section class="card">
          <div class="card-header">
            <div class="min-w-0">
              <h2 class="card-title truncate">{{ r.office.name }}</h2>
              <p class="text-xs text-muted">{{ 'enums.plan.' + r.office.plan | t }} · {{ r.office.city }}</p>
            </div>
            <app-status domain="subscription" [value]="r.office.subscriptionStatus" />
          </div>
          <div class="card-body space-y-4">
            <div>
              <div class="flex justify-between text-[13px]">
                <span class="font-medium">{{ 'settings.sub.meter.storage' | t }}</span>
                <span class="tabular text-muted">{{ mb(r.office.storageUsedMb) }} / {{ limit(r.office.plan) }}</span>
              </div>
              <div class="mt-1.5 h-2 rounded-full bg-surface-3 overflow-hidden"><div class="h-full rounded-full" [class]="bar(r.storagePct)" [style.width.%]="cap(r.storagePct)"></div></div>
            </div>
            <div>
              <div class="flex justify-between text-[13px]">
                <span class="font-medium">{{ 'settings.sub.meter.ai' | t }}</span>
                <span class="tabular text-muted">{{ r.office.aiCreditsUsed }} / {{ r.office.aiCreditsLimit }}</span>
              </div>
              <div class="mt-1.5 h-2 rounded-full bg-surface-3 overflow-hidden"><div class="h-full rounded-full" [class]="bar(r.aiPct)" [style.width.%]="cap(r.aiPct)"></div></div>
            </div>
            <div class="flex justify-between text-[13px] text-muted border-t border-line pt-3">
              <span>{{ 'admin.firms.billing' | t }}</span>
              <span>{{ 'status.subscription.' + r.office.subscriptionStatus | t }} · {{ r.mrr | money }}</span>
            </div>
          </div>
        </section>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsageTab {
  protected readonly stats = inject(FirmStats);
  protected readonly mb = formatMb;
  protected cap = (p: number) => Math.min(100, Math.round(p * 100));
  protected bar = (p: number) => (p >= 0.9 ? 'bg-danger' : p >= 0.75 ? 'bg-warning' : 'bg-accent');
  protected limit(plan: keyof typeof PLANS): string {
    const l = PLANS[plan].limits.storageMb;
    return l ? formatMb(l) : '∞';
  }
}
