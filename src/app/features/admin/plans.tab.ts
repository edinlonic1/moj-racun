import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PlanId } from '../../core/data/models';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { NoticeComponent } from '../../shared/ui/primitives';
import { FirmStats } from './firm-stats';
import { PLANS, PLAN_ORDER, PlanCatalog, formatMb } from './plans';

@Component({
  selector: 'app-admin-plans',
  imports: [FormsModule, IconComponent, NoticeComponent, ...I18N_PIPES],
  template: `
    <div class="mb-4"><app-notice tone="warning">{{ 'admin.plans.notice' | t }}</app-notice></div>
    <section class="card overflow-x-auto">
      <table class="table">
        <thead>
          <tr>
            <th>{{ 'admin.plans.plan' | t }}</th>
            <th class="text-right">{{ 'admin.plans.price' | t }}</th>
            <th class="text-right">{{ 'settings.sub.meter.clients' | t }}</th>
            <th class="text-right">{{ 'settings.sub.meter.employees' | t }}</th>
            <th class="text-right">{{ 'settings.sub.meter.storage' | t }}</th>
            <th class="text-right">{{ 'settings.sub.meter.ai' | t }}</th>
            <th class="text-right">{{ 'admin.plans.firms' | t }}</th>
            <th class="text-right">{{ 'common.actions' | t }}</th>
          </tr>
        </thead>
        <tbody>
          @for (id of order; track id) {
            <tr>
              <td class="font-medium"><span class="badge badge-accent">{{ 'enums.plan.' + id | t }}</span></td>
              <td class="num">
                @if (editing() === id) {
                  <input class="input !h-8 !w-28 text-right" type="number" min="0" step="1" [ngModel]="draft()" (ngModelChange)="draft.set($event)" [attr.aria-label]="'admin.plans.price' | t" />
                } @else {
                  {{ catalog.price(id) !== null ? (catalog.price(id) | money) : ('settings.sub.custom' | t) }}
                }
              </td>
              <td class="num">{{ plans[id].limits.clients ?? '∞' }}</td>
              <td class="num">{{ plans[id].limits.employees ?? '∞' }}</td>
              <td class="num">{{ limitMb(id) }}</td>
              <td class="num">{{ plans[id].limits.aiCredits ?? '∞' }}</td>
              <td class="num">{{ firmCount(id) }}</td>
              <td class="text-right">
                @if (id === 'enterprise') {
                  <span class="text-xs text-subtle">{{ 'settings.sub.custom' | t }}</span>
                } @else if (editing() === id) {
                  <button type="button" class="btn btn-primary btn-sm" (click)="save(id)">{{ 'common.save' | t }}</button>
                  <button type="button" class="btn btn-ghost btn-sm" (click)="editing.set(null)">{{ 'common.cancel' | t }}</button>
                } @else {
                  <button type="button" class="btn btn-ghost btn-sm" (click)="edit(id)"><app-icon name="pencil" [size]="14" /> {{ 'admin.plans.editPrice' | t }}</button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlansTab {
  protected readonly catalog = inject(PlanCatalog);
  private readonly stats = inject(FirmStats);
  private readonly toast = inject(ToastService);
  protected readonly plans = PLANS;
  protected readonly order = PLAN_ORDER;
  protected readonly mb = formatMb;
  protected readonly editing = signal<PlanId | null>(null);
  protected readonly draft = signal(0);

  protected limitMb(id: PlanId): string {
    const l = PLANS[id].limits.storageMb;
    return l ? formatMb(l) : '∞';
  }
  protected firmCount(id: PlanId): number {
    return this.stats.rows().filter((r) => r.office.plan === id).length;
  }
  protected edit(id: PlanId): void {
    this.draft.set((this.catalog.price(id) ?? 0) / 100);
    this.editing.set(id);
  }
  protected save(id: PlanId): void {
    const v = Number(this.draft());
    if (!Number.isFinite(v) || v < 0) {
      this.toast.error('common.invalidAmount');
      return;
    }
    this.catalog.setPrice(id, Math.round(v * 100));
    this.editing.set(null);
    this.toast.success('admin.plans.priceSaved');
  }
}
