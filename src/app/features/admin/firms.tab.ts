import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore, newId, nowIso } from '../../core/data/demo-store';
import { addDays, addMonths, today } from '../../core/data/dates';
import { Office, PlanId } from '../../core/data/models';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { AvatarComponent, DrawerComponent, EmptyStateComponent, ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { FirmRow, FirmStats } from './firm-stats';
import { PLANS, PLAN_ORDER, PlanCatalog, formatMb } from './plans';

@Component({
  selector: 'app-admin-firms',
  imports: [
    AvatarComponent, DrawerComponent, EmptyStateComponent, ModalComponent, NoticeComponent, IconComponent,
    StatusBadgeComponent, PaginationComponent, SearchInputComponent, SortHeaderComponent, ...I18N_PIPES,
  ],
  template: `
    <section class="card">
      <div class="card-header gap-3 flex-wrap">
        <h2 class="card-title">{{ 'admin.firms.title' | t }}</h2>
        <app-search-input class="w-64 ml-auto" [placeholder]="'common.search' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" />
      </div>
      <div class="overflow-x-auto">
        <table class="table">
          <thead>
            <tr>
              <th><app-sort-header key="name" [table]="table">{{ 'common.name' | t }}</app-sort-header></th>
              <th><app-sort-header key="plan" [table]="table">{{ 'admin.firms.plan' | t }}</app-sort-header></th>
              <th><app-sort-header key="status" [table]="table">{{ 'common.status' | t }}</app-sort-header></th>
              <th class="text-right"><app-sort-header key="clients" [table]="table">{{ 'admin.kpi.clients' | t }}</app-sort-header></th>
              <th class="text-right"><app-sort-header key="employees" [table]="table">{{ 'settings.sub.meter.employees' | t }}</app-sort-header></th>
              <th><app-sort-header key="storage" [table]="table">{{ 'settings.sub.meter.storage' | t }}</app-sort-header></th>
              <th><app-sort-header key="ai" [table]="table">{{ 'settings.sub.meter.ai' | t }}</app-sort-header></th>
              <th>{{ 'admin.firms.trialEnds' | t }}</th>
              <th><app-sort-header key="created" [table]="table">{{ 'admin.firms.created' | t }}</app-sort-header></th>
              <th class="text-right">{{ 'common.actions' | t }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of table.rows(); track r.office.id) {
              <tr>
                <td>
                  <div class="flex items-center gap-2.5">
                    <app-avatar [name]="r.office.name" [color]="r.office.brandColor" />
                    <div class="min-w-0"><div class="font-medium text-fg truncate">{{ r.office.name }}</div><div class="text-xs text-muted">{{ r.office.city }}</div></div>
                  </div>
                </td>
                <td><span class="badge badge-accent">{{ 'enums.plan.' + r.office.plan | t }}</span></td>
                <td><app-status domain="subscription" [value]="r.office.subscriptionStatus" /></td>
                <td class="num">{{ r.clients }}</td>
                <td class="num">{{ r.employees }}</td>
                <td class="tabular text-muted whitespace-nowrap">{{ mb(r.office.storageUsedMb) }}</td>
                <td class="min-w-[120px]">
                  <div class="h-1.5 rounded-full bg-surface-3 overflow-hidden"><div class="h-full rounded-full" [class]="r.aiPct >= 0.9 ? 'bg-danger' : r.aiPct >= 0.75 ? 'bg-warning' : 'bg-accent'" [style.width.%]="cap(r.aiPct)"></div></div>
                  <div class="mt-1 text-[11px] tabular text-subtle">{{ r.office.aiCreditsUsed }} / {{ r.office.aiCreditsLimit }}</div>
                </td>
                <td class="tabular text-muted">{{ r.office.trialEndsAt ? (r.office.trialEndsAt | date) : '—' }}</td>
                <td class="tabular text-muted">{{ r.office.createdAt | date }}</td>
                <td class="text-right whitespace-nowrap">
                  <button type="button" class="btn btn-ghost btn-sm" (click)="selectedId.set(r.office.id)"><app-icon name="eye" [size]="14" /> {{ 'common.details' | t }}</button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="10"><app-empty icon="building-2" [title]="'common.noResults' | t" /></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
    </section>

    <app-drawer [open]="!!selected()" (openChange)="!$event && selectedId.set(null)" [title]="selected()?.office?.name ?? ''" [subtitle]="'admin.firms.details' | t" [width]="560">
      @if (selected(); as r) {
        <div class="flex flex-wrap items-center gap-2 mb-4">
          <span class="badge badge-accent">{{ 'enums.plan.' + r.office.plan | t }}</span>
          <app-status domain="subscription" [value]="r.office.subscriptionStatus" />
          <span class="text-xs text-muted">{{ r.office.address }}</span>
        </div>
        <div class="grid grid-cols-2 gap-3 mb-5">
          <div class="rounded-lg border border-line p-3"><div class="text-xs text-muted">{{ 'admin.kpi.clients' | t }}</div><div class="text-lg font-semibold tabular">{{ r.clients }}</div></div>
          <div class="rounded-lg border border-line p-3"><div class="text-xs text-muted">{{ 'admin.firms.mrr' | t }}</div><div class="text-lg font-semibold tabular">{{ r.mrr | money }}</div></div>
          <div class="rounded-lg border border-line p-3"><div class="text-xs text-muted">{{ 'settings.sub.meter.storage' | t }}</div><div class="text-lg font-semibold tabular">{{ mb(r.office.storageUsedMb) }}</div></div>
          <div class="rounded-lg border border-line p-3"><div class="text-xs text-muted">{{ 'settings.sub.meter.ai' | t }}</div><div class="text-lg font-semibold tabular">{{ r.office.aiCreditsUsed }} / {{ r.office.aiCreditsLimit }}</div></div>
        </div>

        <h3 class="text-[13px] font-semibold mb-2">{{ 'admin.firms.users' | t }}</h3>
        <ul class="mb-5 divide-y divide-line rounded-lg border border-line">
          @for (e of employeesOf(r.office.id); track e.id) {
            <li class="flex items-center gap-2.5 px-3 py-2">
              <app-avatar [name]="e.name" [color]="e.color" [size]="24" />
              <span class="text-[13px] flex-1 truncate">{{ e.name }}</span>
              <span class="badge badge-neutral">{{ 'roles.' + e.role | t }}</span>
            </li>
          }
        </ul>

        <h3 class="text-[13px] font-semibold mb-2">{{ 'admin.firms.billingHistory' | t }}</h3>
        <app-notice tone="warning">{{ 'admin.firms.billingNotice' | t }}</app-notice>
        <table class="table mt-2">
          <tbody>
            @for (b of billing(r); track b.period) {
              <tr>
                <td class="tabular">{{ b.period | date }}</td>
                <td class="num">{{ b.amount | money }}</td>
                <td class="text-right"><span class="badge" [class]="b.paid ? 'badge-success' : 'badge-danger'">{{ (b.paid ? 'admin.firms.paid' : 'admin.firms.unpaid') | t }}</span></td>
              </tr>
            }
          </tbody>
        </table>

      }
      @if (selected(); as r) {
        <div footer class="flex flex-wrap justify-end gap-2 w-full">
          <button type="button" class="btn btn-secondary btn-sm" (click)="openPlanModal(r.office)"><app-icon name="credit-card" [size]="14" /> {{ 'admin.firms.changePlan' | t }}</button>
          <button type="button" class="btn btn-secondary btn-sm" [disabled]="r.office.subscriptionStatus !== 'trial'" (click)="extendTrial(r.office)"><app-icon name="clock" [size]="14" /> {{ 'admin.firms.extendTrial' | t }}</button>
          <button type="button" class="btn btn-secondary btn-sm" [disabled]="r.office.subscriptionStatus !== 'past_due'" (click)="payment(r.office)"><app-icon name="hand-coins" [size]="14" /> {{ 'admin.firms.simulatePayment' | t }}</button>
          @if (r.office.subscriptionStatus === 'cancelled') {
            <button type="button" class="btn btn-primary btn-sm" (click)="setStatus(r.office, 'active')">{{ 'admin.firms.reactivate' | t }}</button>
          } @else {
            <button type="button" class="btn btn-danger btn-sm" (click)="suspend(r.office)">{{ 'admin.firms.suspend' | t }}</button>
          }
        </div>
      }
    </app-drawer>

    <app-modal [(open)]="planOpen" [title]="'admin.firms.changePlan' | t" size="sm">
      <label class="label" for="ap-plan">{{ 'admin.firms.plan' | t }}</label>
      <select id="ap-plan" class="select" [value]="newPlan()" (change)="newPlan.set($any($event.target).value)">
        @for (p of order; track p) { <option [value]="p">{{ 'enums.plan.' + p | t }}</option> }
      </select>
      <ng-container footer>
        <button type="button" class="btn btn-secondary" (click)="planOpen.set(false)">{{ 'common.cancel' | t }}</button>
        <button type="button" class="btn btn-primary" (click)="applyPlan()">{{ 'common.confirm' | t }}</button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FirmsTab {
  private readonly stats = inject(FirmStats);
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18nService);
  private readonly catalog = inject(PlanCatalog);

  protected readonly order = PLAN_ORDER;
  protected readonly mb = formatMb;
  protected readonly selectedId = signal<string | null>(null);
  protected readonly selected = computed(() => this.stats.rows().find((r) => r.office.id === this.selectedId()) ?? null);
  protected readonly planOpen = signal(false);
  protected readonly newPlan = signal<PlanId>('professional');
  protected cap = (p: number) => Math.min(100, Math.round(p * 100));

  protected readonly table = createTable(this.stats.rows, {
    search: (r) => `${r.office.name} ${r.office.city}`,
    sort: {
      name: (r) => r.office.name,
      plan: (r) => PLAN_ORDER.indexOf(r.office.plan),
      status: (r) => r.office.subscriptionStatus,
      clients: (r) => r.clients,
      employees: (r) => r.employees,
      storage: (r) => r.office.storageUsedMb,
      ai: (r) => r.aiPct,
      created: (r) => r.office.createdAt,
    },
    pageSize: 10,
    initialSort: ['name', 'asc'],
  });

  protected employeesOf(officeId: string) {
    return this.store.state().employees.filter((e) => e.officeId === officeId);
  }

  /** Simulated billing history: last 6 monthly invoices at the current plan price; unpaid latest when past due. */
  protected billing(r: FirmRow): { period: string; amount: number; paid: boolean }[] {
    const o = r.office;
    if (o.subscriptionStatus === 'trial') return [];
    const amount = this.catalog.price(o.plan) ?? 0;
    return Array.from({ length: 6 }, (_, i) => ({
      period: addMonths(today(), -i),
      amount,
      paid: !(i === 0 && o.subscriptionStatus === 'past_due') && o.subscriptionStatus !== 'cancelled',
    }));
  }

  protected openPlanModal(o: Office): void {
    this.newPlan.set(o.plan);
    this.planOpen.set(true);
  }

  protected applyPlan(): void {
    const id = this.selectedId();
    const plan = this.newPlan();
    if (!id) return;
    this.mutate(id, (o) => ({ ...o, plan, aiCreditsLimit: PLANS[plan].limits.aiCredits ?? o.aiCreditsLimit }), 'admin.plan.change', plan);
    this.planOpen.set(false);
    this.toast.success('admin.firms.planChanged', { plan: this.i18n.t('enums.plan.' + plan) });
  }

  protected extendTrial(o: Office): void {
    const from = o.trialEndsAt && o.trialEndsAt > today() ? o.trialEndsAt : today();
    const to = addDays(from, 14);
    this.mutate(o.id, (x) => ({ ...x, trialEndsAt: to }), 'admin.trial.extend', to);
    this.toast.success('admin.firms.trialExtended');
  }

  protected payment(o: Office): void {
    this.mutate(o.id, (x) => ({ ...x, subscriptionStatus: 'active' }), 'admin.payment.simulate', o.name);
    this.toast.success('admin.firms.paymentDone');
  }

  protected setStatus(o: Office, status: Office['subscriptionStatus']): void {
    this.mutate(o.id, (x) => ({ ...x, subscriptionStatus: status }), 'admin.status', `${o.name}: ${status}`);
    this.toast.success('admin.firms.statusChanged');
  }

  protected async suspend(o: Office): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'admin.firms.suspendTitle',
      messageKey: 'admin.firms.suspendMessage',
      params: { name: o.name },
      confirmKey: 'admin.firms.suspend',
      danger: true,
    });
    if (ok) this.setStatus(o, 'cancelled');
  }

  private mutate(officeId: string, fn: (o: Office) => Office, action: string, target: string): void {
    // platform admin acts across tenants; the audit entry is attached to the affected office
    this.store.patch((s) => ({
      offices: s.offices.map((o) => (o.id === officeId ? fn(o) : o)),
      audit: [
        { id: newId('au'), officeId, at: nowIso(), userId: this.session.user().id, action, target },
        ...s.audit,
      ].slice(0, 500),
    }));
  }
}
