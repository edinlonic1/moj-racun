import { LowerCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore } from '../../core/data/demo-store';
import { PlanId } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PLANS, PLAN_ORDER, PlanCatalog, YEARLY_DISCOUNT_PCT, formatMb, yearlyPrice } from '../admin/plans';

interface Meter {
  key: string;
  used: number;
  limit: number | null;
  usedLabel: string;
  limitLabel: string;
}

@Component({
  selector: 'app-settings-subscription',
  imports: [IconComponent, ModalComponent, NoticeComponent, StatusBadgeComponent, LowerCasePipe, ...I18N_PIPES],
  template: `
    <div class="mb-4"><app-notice tone="warning">{{ 'settings.sub.demoNotice' | t }}</app-notice></div>

    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">{{ 'settings.sub.current' | t }}</h2>
          <p class="text-xs text-muted mt-0.5">{{ office().name }}</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="badge badge-accent">{{ 'enums.plan.' + office().plan | t }}</span>
          <app-status domain="subscription" [value]="office().subscriptionStatus" />
        </div>
      </div>
      <div class="card-body">
        @if (office().trialEndsAt) {
          <p class="mb-4 text-[13px] text-muted">{{ 'settings.sub.trialEnds' | t }}: <b class="text-fg">{{ office().trialEndsAt | date }}</b></p>
        }
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          @for (m of meters(); track m.key) {
            <div>
              <div class="flex items-baseline justify-between text-[13px]">
                <span class="font-medium text-fg">{{ 'settings.sub.meter.' + m.key | t }}</span>
                <span class="tabular text-muted">{{ m.usedLabel }} / {{ m.limitLabel }}</span>
              </div>
              <div class="mt-2 h-2 rounded-full bg-surface-3 overflow-hidden" role="progressbar" [attr.aria-valuenow]="pct(m)" aria-valuemin="0" aria-valuemax="100">
                <div class="h-full rounded-full" [class]="pct(m) >= 90 ? 'bg-danger' : pct(m) >= 75 ? 'bg-warning' : 'bg-accent'" [style.width.%]="pct(m)"></div>
              </div>
            </div>
          }
        </div>
      </div>
    </section>

    <h2 class="mt-6 mb-3 text-[15px] font-semibold text-fg">{{ 'settings.sub.plans' | t }}</h2>
    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      @for (id of order; track id) {
        <article class="card flex flex-col p-5" [class.ring-2]="id === office().plan" [class.ring-accent]="id === office().plan">
          <div class="flex items-center justify-between">
            <h3 class="text-[15px] font-semibold">{{ 'enums.plan.' + id | t }}</h3>
            @if (id === office().plan) { <span class="badge badge-success">{{ 'settings.sub.currentBadge' | t }}</span> }
          </div>
          <div class="mt-3 text-[26px] font-semibold tracking-tight tabular">
            @if (catalog.price(id) !== null) {
              {{ catalog.price(id) | money }}<span class="text-xs font-normal text-muted"> {{ 'settings.sub.perMonth' | t }}</span>
            } @else { {{ 'settings.sub.custom' | t }} }
          </div>
          <ul class="mt-4 space-y-1.5 text-[13px] text-muted flex-1">
            <li class="flex gap-2"><app-icon name="users" [size]="14" class="mt-0.5 text-subtle" /> {{ limitText(id, 'clients') }} {{ 'settings.sub.meter.clients' | t | lowercase }}</li>
            <li class="flex gap-2"><app-icon name="user" [size]="14" class="mt-0.5 text-subtle" /> {{ limitText(id, 'employees') }} {{ 'settings.sub.meter.employees' | t | lowercase }}</li>
            <li class="flex gap-2"><app-icon name="database" [size]="14" class="mt-0.5 text-subtle" /> {{ limitText(id, 'storageMb') }}</li>
            <li class="flex gap-2"><app-icon name="sparkles" [size]="14" class="mt-0.5 text-subtle" /> {{ limitText(id, 'aiCredits') }} {{ 'settings.sub.meter.ai' | t | lowercase }}</li>
            @for (f of plans[id].features; track f) {
              <li class="flex gap-2"><app-icon name="check" [size]="14" class="mt-0.5 text-success" /> <span>{{ 'settings.plan.feature.' + f | t }}@if (!session.inEdition($any(f))) { <span class="badge badge-neutral ml-1">{{ 'upgrade.soon' | t }}</span> }</span></li>
            }
          </ul>
          <button type="button" class="btn mt-5" [class]="id === office().plan ? 'btn-secondary' : 'btn-primary'"
            [disabled]="id === office().plan || !canManage()" (click)="choose(id)">
            {{ (id === 'enterprise' ? 'settings.sub.contactSales' : 'settings.sub.select') | t }}
          </button>
        </article>
      }
    </div>
    @if (!canManage()) { <p class="mt-3 text-xs text-subtle">{{ 'settings.sub.ownerOnly' | t }}</p> }

    <app-modal [(open)]="modalOpen" [title]="'settings.sub.upgradeTitle' | t" [subtitle]="'settings.sub.upgradeSub' | t" size="md">
      <div class="space-y-5">
        <div>
          <div class="label">{{ 'settings.sub.choosePlan' | t }}</div>
          <div class="grid grid-cols-3 gap-2">
            @for (id of selectable; track id) {
              <button type="button" class="chip justify-center" [class.active]="target() === id" (click)="target.set(id)">{{ 'enums.plan.' + id | t }}</button>
            }
          </div>
        </div>
        <div>
          <div class="label">{{ 'settings.sub.period' | t }}</div>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" class="chip justify-center" [class.active]="!yearly()" (click)="yearly.set(false)">{{ 'settings.sub.monthly' | t }}</button>
            <button type="button" class="chip justify-center" [class.active]="yearly()" (click)="yearly.set(true)">{{ 'settings.sub.yearly' | t: { pct: discount } }}</button>
          </div>
        </div>
        <div class="rounded-lg bg-surface-2 border border-line p-4 flex items-center justify-between">
          <span class="text-[13px] text-muted">{{ 'settings.sub.total' | t }}</span>
          <span class="text-xl font-semibold tabular">{{ total() | money }} <span class="text-xs font-normal text-muted">{{ (yearly() ? 'settings.sub.perYear' : 'settings.sub.perMonth') | t }}</span></span>
        </div>
        @if (blocker()) { <app-notice tone="danger">{{ 'settings.sub.blocked' | t: { what: blocker() } }}</app-notice> }
        <app-notice tone="warning">{{ 'settings.sub.noPayment' | t }}</app-notice>
      </div>
      <ng-container footer>
        <button type="button" class="btn btn-secondary" (click)="modalOpen.set(false)">{{ 'common.cancel' | t }}</button>
        <button type="button" class="btn btn-primary" [disabled]="!!blocker()" (click)="confirmChange()">{{ 'settings.sub.confirm' | t }}</button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionTab {
  protected readonly session = inject(SessionService);
  private readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly toast = inject(ToastService);
  private readonly workflow = inject(WorkflowService);
  private readonly i18n = inject(I18nService);
  protected readonly catalog = inject(PlanCatalog);

  protected readonly plans = PLANS;
  protected readonly order = PLAN_ORDER;
  protected readonly selectable: PlanId[] = ['starter', 'professional', 'business'];
  protected readonly discount = YEARLY_DISCOUNT_PCT;
  protected readonly office = this.session.office;
  protected readonly canManage = () => this.session.allowed('subscription.manage');
  protected readonly modalOpen = signal(false);
  protected readonly target = signal<PlanId>('professional');
  protected readonly yearly = signal(false);

  protected readonly meters = computed<Meter[]>(() => {
    const o = this.office();
    const lim = PLANS[o.plan].limits;
    const clients = this.data.activeClients().length;
    const emps = this.data.employees().length;
    const lbl = (n: number | null) => (n === null ? '∞' : String(n));
    return [
      { key: 'clients', used: clients, limit: lim.clients, usedLabel: String(clients), limitLabel: lbl(lim.clients) },
      { key: 'employees', used: emps, limit: lim.employees, usedLabel: String(emps), limitLabel: lbl(lim.employees) },
      { key: 'storage', used: o.storageUsedMb, limit: lim.storageMb, usedLabel: formatMb(o.storageUsedMb), limitLabel: lim.storageMb ? formatMb(lim.storageMb) : '∞' },
      { key: 'ai', used: o.aiCreditsUsed, limit: o.aiCreditsLimit, usedLabel: String(o.aiCreditsUsed), limitLabel: String(o.aiCreditsLimit) },
    ];
  });

  protected readonly total = computed(() => {
    const m = this.catalog.price(this.target()) ?? 0;
    return this.yearly() ? yearlyPrice(m) : m;
  });

  /** Downgrade guard: the target plan must still fit current usage. */
  protected readonly blocker = computed(() => {
    const lim = PLANS[this.target()].limits;
    const o = this.office();
    if (lim.clients !== null && this.data.activeClients().length > lim.clients) return 'clients';
    if (lim.employees !== null && this.data.employees().length > lim.employees) return 'employees';
    if (lim.storageMb !== null && o.storageUsedMb > lim.storageMb) return 'storage';
    return '';
  });

  protected pct(m: Meter): number {
    return m.limit ? Math.min(100, Math.round((m.used / m.limit) * 100)) : 0;
  }

  protected limitText(id: PlanId, k: 'clients' | 'employees' | 'storageMb' | 'aiCredits'): string {
    const v = PLANS[id].limits[k];
    if (v === null) return '∞';
    return k === 'storageMb' ? formatMb(v) : String(v);
  }

  protected choose(id: PlanId): void {
    if (id === 'enterprise') {
      this.toast.info('settings.sub.salesToast');
      return;
    }
    this.target.set(id);
    this.yearly.set(false);
    this.modalOpen.set(true);
  }

  protected confirmChange(): void {
    if (this.blocker()) return;
    const plan = this.target();
    const officeId = this.session.officeId();
    this.store.update('offices', (l) =>
      l.map((o) =>
        o.id === officeId
          ? { ...o, plan, subscriptionStatus: 'active' as const, trialEndsAt: undefined, aiCreditsLimit: PLANS[plan].limits.aiCredits ?? o.aiCreditsLimit }
          : o,
      ),
    );
    this.workflow.audit('subscription.change', `${plan} (${this.yearly() ? 'yearly' : 'monthly'})`);
    this.modalOpen.set(false);
    this.toast.success('settings.sub.changed', { plan: this.i18n.t('enums.plan.' + plan) });
  }
}
