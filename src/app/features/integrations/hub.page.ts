import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, KpiComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, createTable } from '../../shared/ui/table';
import { CATEGORIES, ConnectorCategory, ConnectorDef } from './catalog';
import { ConnectModal } from './connect-modal';
import { ConnectorTileComponent } from './connector-tile';
import { HubRow, IntegrationService } from './integration.service';

@Component({
  selector: 'app-integrations-hub',
  imports: [
    ...I18N_PIPES,
    FormsModule,
    RouterLink,
    IconComponent,
    EmptyStateComponent,
    KpiComponent,
    NoticeComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
    SearchInputComponent,
    PaginationComponent,
    ConnectorTileComponent,
    ConnectModal,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'integrations.title' | t" [subtitle]="'integrations.subtitle' | t" [demo]="true" />
      <app-notice tone="warning">{{ 'integrations.simulatedNotice' | t }}</app-notice>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
        <app-kpi icon="plug" tone="success" [label]="'integrations.stats.connected' | t" [value]="connected()" [hint]="'integrations.stats.ofTotal' | t: { n: svc.rows().length }" />
        <app-kpi icon="circle-alert" [tone]="errors() ? 'danger' : 'neutral'" [label]="'integrations.stats.errors' | t" [value]="errors()" />
        <app-kpi icon="settings" tone="warning" [label]="'integrations.stats.needsConfig' | t" [value]="needsConfig()" />
        <app-kpi icon="refresh-cw" tone="info" [label]="'integrations.stats.lastSync' | t" [value]="lastSync() ? (lastSync() | ago) : '—'" />
      </div>

      <div class="mt-5 flex flex-wrap gap-2" role="tablist">
        <button type="button" class="chip" [class.active]="category() === ''" (click)="setCategory('')">{{ 'common.all' | t }} <span class="tabular opacity-70">{{ svc.rows().length }}</span></button>
        @for (c of categories; track c) {
          <button type="button" class="chip" [class.active]="category() === c" (click)="setCategory(c)">{{ 'integrations.category.' + c | t }} <span class="tabular opacity-70">{{ countIn(c) }}</span></button>
        }
      </div>

      <div class="mt-3 flex flex-wrap items-end gap-3">
        <div class="w-72"><app-search-input [placeholder]="'integrations.search' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" /></div>
        <select class="select w-52" [attr.aria-label]="'common.status' | t" [ngModel]="status()" (ngModelChange)="status.set($event); table.page.set(1)">
          <option value="">{{ 'integrations.allStatuses' | t }}</option>
          @for (s of statuses; track s) { <option [value]="s">{{ 'status.connection.' + s | t }}</option> }
        </select>
      </div>

      @if (table.total() === 0) {
        <div class="card mt-4"><app-empty icon="plug" [title]="'common.noResults' | t" /></div>
      } @else {
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 mt-4">
          @for (r of table.rows(); track r.def.id) {
            <article class="card p-4 flex flex-col gap-3 hover:border-line-strong transition-colors">
              <div class="flex items-start gap-3">
                <app-connector-tile [name]="r.def.name" [color]="r.def.color" />
                <div class="min-w-0 flex-1">
                  <a [routerLink]="['/integrations', r.def.id]" class="text-[14px] font-semibold text-fg hover:text-accent block truncate">{{ r.def.name }}</a>
                  <div class="text-xs text-subtle">{{ 'integrations.category.' + r.def.category | t }}</div>
                </div>
                <app-status domain="connection" [value]="r.status" />
              </div>
              <p class="text-[12.5px] text-muted line-clamp-2 min-h-9">{{ 'integrations.desc.' + r.def.id | t }}</p>
              <div class="text-xs text-subtle flex items-center gap-1.5"><app-icon name="clock" [size]="13" />
                @if (r.connection?.lastSyncAt; as ls) { {{ 'integrations.lastSync' | t }}: {{ ls | ago }} } @else { {{ 'integrations.neverSynced' | t }} }</div>
              <div class="mt-auto flex flex-wrap gap-2 pt-1">
                @if (r.status === 'connected') {
                  <button type="button" class="btn btn-secondary btn-sm" [disabled]="!canManage() || svc.busy().has(r.def.id)" (click)="sync(r)">
                    <app-icon name="refresh-cw" [size]="14" [class.animate-spin]="svc.busy().has(r.def.id)" />{{ 'integrations.syncNow' | t }}</button>
                } @else {
                  <button type="button" class="btn btn-primary btn-sm" [disabled]="!canManage()" (click)="openConnect(r.def)">
                    <app-icon name="link-2" [size]="14" />{{ (r.status === 'requires_configuration' || r.status === 'error' ? 'integrations.configure' : 'integrations.connectBtn') | t }}</button>
                }
                <a class="btn btn-ghost btn-sm" [routerLink]="['/integrations', r.def.id]">{{ 'common.details' | t }}</a>
              </div>
            </article>
          }
        </div>
        <div class="card mt-3">
          <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
        </div>
      }
    </div>

    @if (selected(); as def) {
      <app-connect-modal [def]="def" [(open)]="modalOpen" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HubPage {
  protected readonly svc = inject(IntegrationService);
  private readonly session = inject(SessionService);
  private readonly i18n = inject(I18nService);
  protected readonly categories = CATEGORIES;
  protected readonly statuses = ['connected', 'error', 'requires_configuration', 'not_connected', 'available'] as const;
  protected readonly category = signal<ConnectorCategory | ''>('');
  protected readonly status = signal('');
  protected readonly selected = signal<ConnectorDef | null>(null);
  protected readonly modalOpen = signal(false);
  protected readonly canManage = computed(() => this.session.allowed('integration.manage'));

  protected readonly connected = computed(() => this.svc.rows().filter((r) => r.status === 'connected').length);
  protected readonly errors = computed(() => this.svc.rows().filter((r) => r.status === 'error').length);
  protected readonly needsConfig = computed(() => this.svc.rows().filter((r) => r.status === 'requires_configuration').length);
  protected readonly lastSync = computed(() =>
    this.svc.rows().map((r) => r.connection?.lastSuccessAt ?? '').reduce((a, b) => (b > a ? b : a), '') || '',
  );

  private readonly filtered = computed(() =>
    this.svc.rows().filter((r) => (!this.category() || r.def.category === this.category()) && (!this.status() || r.status === this.status())),
  );
  protected readonly table = createTable(this.filtered, {
    search: (r) => `${r.def.name} ${this.i18n.t('integrations.desc.' + r.def.id)} ${this.i18n.t('integrations.category.' + r.def.category)}`,
    sort: { name: (r) => r.def.name },
    initialSort: ['name', 'asc'],
    pageSize: 12,
  });

  protected countIn(c: ConnectorCategory): number {
    return this.svc.rows().filter((r) => r.def.category === c).length;
  }
  protected setCategory(c: ConnectorCategory | ''): void {
    this.category.set(c);
    this.table.page.set(1);
  }
  protected openConnect(def: ConnectorDef): void {
    this.selected.set(def);
    this.modalOpen.set(true);
  }
  protected sync(r: HubRow): void {
    void this.svc.sync(r.def.id);
  }
}
