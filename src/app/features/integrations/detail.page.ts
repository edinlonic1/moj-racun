import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { SyncLog } from '../../core/data/models';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, NoticeComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { ConnectModal } from './connect-modal';
import { ConnectorTileComponent } from './connector-tile';
import { IntegrationService } from './integration.service';

@Component({
  selector: 'app-integration-detail',
  imports: [
    ...I18N_PIPES,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    EmptyStateComponent,
    NoticeComponent,
    StatusBadgeComponent,
    SearchInputComponent,
    SortHeaderComponent,
    PaginationComponent,
    ConnectorTileComponent,
    ConnectModal,
  ],
  template: `
    <div class="page">
      <a routerLink="/integrations" class="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg mb-3"><app-icon name="arrow-left" [size]="14" />{{ 'integrations.detail.back' | t }}</a>
      @if (def(); as d) {
        <div class="flex flex-wrap items-center gap-4 mb-5">
          <app-connector-tile [name]="d.name" [color]="d.color" [size]="52" />
          <div class="min-w-0 flex-1">
            <h1 class="text-[22px] font-semibold tracking-tight flex items-center gap-2">{{ d.name }}<span class="badge badge-demo">{{ 'common.simulated' | t }}</span></h1>
            <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
              <app-status domain="connection" [value]="status()" />
              <span>{{ 'integrations.category.' + d.category | t }}</span>
              <span>·</span><span>{{ 'integrations.desc.' + d.id | t }}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            @if (conn(); as c) {
              <label class="inline-flex items-center gap-2 text-[13px] mr-2"><input type="checkbox" role="switch" [checked]="c.enabled" [disabled]="!canManage() || status() === 'not_connected'" (change)="toggleEnabled($event)" />{{ 'integrations.detail.enabled' | t }}</label>
            }
            @if (status() === 'connected') {
              <button type="button" class="btn btn-primary" [disabled]="!canManage() || busy()" (click)="sync()"><app-icon name="refresh-cw" [class.animate-spin]="busy()" />{{ 'integrations.syncNow' | t }}</button>
              <button type="button" class="btn btn-secondary" [disabled]="!canManage() || busy()" (click)="test()"><app-icon name="plug-zap" />{{ 'integrations.connect.test' | t }}</button>
              <button type="button" class="btn btn-secondary" [disabled]="!canManage() || busy()" (click)="disconnect()"><app-icon name="unplug" />{{ 'integrations.disconnect' | t }}</button>
            } @else {
              <button type="button" class="btn btn-primary" [disabled]="!canManage()" (click)="modalOpen.set(true)"><app-icon name="link-2" />{{ (status() === 'error' || status() === 'requires_configuration' ? 'integrations.configure' : 'integrations.connectBtn') | t }}</button>
              @if (status() === 'error') {
                <button type="button" class="btn btn-secondary" [disabled]="!canManage() || busy()" (click)="sync()"><app-icon name="refresh-cw" />{{ 'integrations.syncNow' | t }}</button>
              }
            }
          </div>
        </div>
        @if (!canManage()) { <app-notice tone="info">{{ 'integrations.detail.readOnly' | t }}</app-notice> }

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-3 mt-4">
          <section class="card lg:col-span-2">
            <div class="card-header"><h2 class="card-title">{{ 'integrations.detail.settings' | t }}</h2></div>
            <div class="card-body">
              @if (settingFields().length) {
                <form [formGroup]="form()" (ngSubmit)="saveSettings()" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  @for (f of settingFields(); track f.key) {
                    <div>
                      @if (f.type === 'toggle') {
                        <label class="inline-flex items-center gap-2 text-[13px] h-9"><input type="checkbox" [checked]="form().controls[f.key].value === 'true'" (change)="setToggle(f.key, $event)" />{{ 'integrations.field.' + f.key | t }}</label>
                      } @else {
                        <label class="label" [for]="'sf-' + f.key">{{ 'integrations.field.' + f.key | t }}</label>
                        @if (f.type === 'select') {
                          <select class="select" [id]="'sf-' + f.key" [formControlName]="f.key">@for (o of f.options; track o) { <option [value]="o">{{ o }}</option> }</select>
                        } @else {
                          <input class="input" [id]="'sf-' + f.key" [formControlName]="f.key" [class.invalid]="form().controls[f.key].invalid && form().controls[f.key].touched" />
                          @if (form().controls[f.key].invalid && form().controls[f.key].touched) { <p class="field-error">{{ 'common.required' | t }}</p> }
                        }
                      }
                    </div>
                  }
                  <div class="sm:col-span-2 flex items-center justify-between gap-3 pt-1">
                    <p class="text-xs text-subtle flex gap-1.5"><app-icon name="lock" [size]="13" class="mt-0.5" />{{ 'integrations.detail.secretsNote' | t }}</p>
                    <button type="submit" class="btn btn-primary" [disabled]="!canManage() || !conn()"><app-icon name="save" />{{ 'common.save' | t }}</button>
                  </div>
                </form>
              } @else {
                <p class="text-[13px] text-muted">{{ 'integrations.detail.noSettings' | t }}</p>
              }
            </div>
          </section>

          <section class="card self-start">
            <div class="card-header"><h2 class="card-title">{{ 'integrations.detail.health' | t }}</h2></div>
            <dl class="card-body space-y-3 text-[13px]">
              <div><dt class="text-xs text-subtle">{{ 'integrations.lastSync' | t }}</dt><dd class="font-medium tabular">{{ conn()?.lastSyncAt | datetime }}</dd></div>
              <div><dt class="text-xs text-subtle">{{ 'integrations.detail.lastSuccess' | t }}</dt><dd class="font-medium tabular">{{ conn()?.lastSuccessAt | datetime }}</dd></div>
              <div>
                <dt class="text-xs text-subtle mb-1">{{ 'integrations.detail.errorHistory' | t }} ({{ errorLogs().length }})</dt>
                <dd>
                  <ul class="space-y-1">
                    @for (l of errorLogs().slice(0, 4); track l.id) {
                      <li class="text-xs text-danger flex gap-1.5"><app-icon name="x-circle" [size]="13" class="mt-0.5 shrink-0" /><span>{{ 'integrations.log.' + l.key | t: l.params }} <span class="text-subtle">· {{ l.at | datetime }}</span></span></li>
                    } @empty { <li class="text-xs text-muted">{{ 'integrations.detail.noErrors' | t }}</li> }
                  </ul>
                </dd>
              </div>
            </dl>
          </section>
        </div>

        <section class="card mt-4">
          <div class="card-header"><div><h2 class="card-title">{{ 'integrations.detail.mapping' | t }}</h2><p class="text-xs text-muted mt-0.5">{{ 'integrations.detail.mappingHint' | t }}</p></div>
            <button type="button" class="btn btn-secondary btn-sm" [disabled]="!canManage() || !conn()" (click)="addMapping()"><app-icon name="plus" [size]="14" />{{ 'common.add' | t }}</button></div>
          <div class="card-body !pb-4">
            @for (m of mappings(); track $index) {
              <div class="flex items-center gap-2 mb-2">
                <input class="input" [attr.aria-label]="'integrations.detail.source' | t" [value]="m.source" (input)="editMapping($index, 'source', $event)" [disabled]="!canManage()" />
                <app-icon name="arrow-right" [size]="16" class="text-subtle shrink-0" />
                <input class="input" [attr.aria-label]="'integrations.detail.target' | t" [value]="m.target" (input)="editMapping($index, 'target', $event)" [disabled]="!canManage()" />
                <button type="button" class="btn-icon shrink-0" [attr.aria-label]="'common.delete' | t" [disabled]="!canManage()" (click)="removeMapping($index)"><app-icon name="trash-2" /></button>
              </div>
            } @empty {
              <p class="text-[13px] text-muted">{{ 'integrations.detail.noMappings' | t }}</p>
            }
            <div class="flex justify-end mt-2"><button type="button" class="btn btn-primary btn-sm" [disabled]="!canManage() || !conn() || !mappingsDirty()" (click)="saveMappings()"><app-icon name="save" [size]="14" />{{ 'integrations.detail.saveMappings' | t }}</button></div>
          </div>
        </section>

        <section class="card mt-4">
          <div class="card-header"><h2 class="card-title">{{ 'integrations.detail.logs' | t }}</h2>
            <div class="flex items-center gap-2">
              <select class="select w-36" [attr.aria-label]="'integrations.detail.level' | t" [ngModel]="level()" (ngModelChange)="level.set($event); logs.page.set(1)">
                <option value="">{{ 'integrations.detail.allLevels' | t }}</option>
                @for (l of levels; track l) { <option [value]="l">{{ 'integrations.level.' + l | t }}</option> }
              </select>
              <div class="w-56"><app-search-input [placeholder]="'common.search' | t" [value]="logs.query()" (valueChange)="logs.setQuery($event)" /></div>
            </div></div>
          @if (logs.total() === 0) {
            <app-empty icon="history" [title]="'integrations.detail.noLogs' | t" />
          } @else {
            <div class="overflow-x-auto"><table class="table">
              <thead><tr>
                <th><app-sort-header key="at" [table]="logs">{{ 'common.date' | t }}</app-sort-header></th>
                <th><app-sort-header key="level" [table]="logs">{{ 'integrations.detail.level' | t }}</app-sort-header></th>
                <th>{{ 'integrations.detail.message' | t }}</th>
              </tr></thead>
              <tbody>
                @for (l of logs.rows(); track l.id) {
                  <tr>
                    <td class="tabular whitespace-nowrap">{{ l.at | datetime }}</td>
                    <td><span class="badge" [class]="'badge-' + levelTone[l.level]">{{ 'integrations.level.' + l.level | t }}</span></td>
                    <td>{{ 'integrations.log.' + l.key | t: l.params }}</td>
                  </tr>
                }
              </tbody>
            </table></div>
            <app-pagination [page]="logs.page()" [pageCount]="logs.pageCount()" [total]="logs.total()" [pageSize]="logs.pageSize()" (pageChange)="logs.page.set($event)" />
          }
        </section>

        <section class="card mt-4">
          <div class="card-header"><h2 class="card-title">{{ 'integrations.detail.production' | t }}</h2></div>
          <div class="card-body text-[13px] text-muted space-y-2">
            <p>{{ 'integrations.detail.productionText' | t }}</p>
            <p class="flex flex-wrap gap-2">@for (t of d.dataTypes; track t) { <span class="badge badge-neutral">{{ 'integrations.data.' + t | t }}</span> }
              <a [attr.href]="d.docsUrl" target="_blank" rel="noopener noreferrer" class="text-accent hover:underline inline-flex items-center gap-1">{{ 'integrations.detail.docs' | t }}<app-icon name="external-link" [size]="12" /></a>
              <span class="badge badge-demo">{{ 'grants.detail.placeholder' | t }}</span></p>
          </div>
        </section>
        <app-connect-modal [def]="d" [(open)]="modalOpen" />
      } @else {
        <div class="card"><app-empty icon="plug" [title]="'integrations.detail.notFound' | t" /></div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailPage {
  protected readonly svc = inject(IntegrationService);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18nService);
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('id') ?? '')), { initialValue: '' });
  protected readonly def = computed(() => this.svc.def(this.id()));
  protected readonly conn = computed(() => this.svc.connection(this.id()));
  protected readonly status = computed(() => this.conn()?.status ?? 'available');
  protected readonly busy = computed(() => this.svc.busy().has(this.id()));
  protected readonly canManage = computed(() => this.session.allowed('integration.manage'));
  protected readonly modalOpen = signal(false);
  protected readonly levels = ['info', 'warning', 'error'] as const;
  protected readonly levelTone: Record<SyncLog['level'], string> = { info: 'info', warning: 'warning', error: 'danger' };
  protected readonly level = signal('');

  protected readonly settingFields = computed(() => (this.def()?.fields ?? []).filter((f) => !f.secret));
  /** Rebuilt when navigating between connectors (not on every settings update); computed so it exists on first render. */
  protected readonly form = computed(() => {
    this.id();
    return untracked(() => {
      const saved = this.conn()?.settings ?? {};
      const controls: Record<string, FormControl<string>> = {};
      for (const f of this.settingFields())
        controls[f.key] = new FormControl(saved[f.key] ?? (f.type === 'select' ? (f.options?.[0] ?? '') : f.type === 'toggle' ? 'false' : ''), {
          nonNullable: true,
          validators: f.required ? [Validators.required] : [],
        });
      return new FormGroup(controls);
    });
  });
  protected readonly mappings = signal<{ source: string; target: string }[]>([]);
  protected readonly mappingsDirty = computed(
    () => JSON.stringify(this.mappings()) !== JSON.stringify(this.conn()?.mappings ?? []),
  );

  protected readonly errorLogs = computed(() => (this.conn()?.logs ?? []).filter((l) => l.level === 'error'));
  private readonly filteredLogs = computed(() => (this.conn()?.logs ?? []).filter((l) => !this.level() || l.level === this.level()));
  protected readonly logs = createTable(this.filteredLogs, {
    search: (l) => this.i18n.t('integrations.log.' + l.key, l.params),
    sort: { at: (l) => l.at, level: (l) => l.level },
    initialSort: ['at', 'desc'],
    pageSize: 10,
  });

  constructor() {
    // Rebuild editable state when navigating between connectors (not on every settings update).
    effect(() => {
      this.id();
      untracked(() => {
this.mappings.set((this.conn()?.mappings ?? []).map((m) => ({ ...m })));
      });
    });
  }

  protected setToggle(key: string, e: Event): void {
    this.form().controls[key].setValue((e.target as HTMLInputElement).checked ? 'true' : 'false');
  }
  protected saveSettings(): void {
    this.form().markAllAsTouched();
    if (this.form().invalid) return;
    const settings = { ...(this.conn()?.settings ?? {}) };
    for (const f of this.settingFields()) settings[f.key] = this.form().controls[f.key].value;
    void this.svc.configure(this.id(), { settings });
  }
  protected toggleEnabled(e: Event): void {
    void this.svc.configure(this.id(), { enabled: (e.target as HTMLInputElement).checked });
  }
  protected addMapping(): void {
    this.mappings.update((m) => [...m, { source: '', target: '' }]);
  }
  protected removeMapping(i: number): void {
    this.mappings.update((m) => m.filter((_, idx) => idx !== i));
  }
  protected editMapping(i: number, field: 'source' | 'target', e: Event): void {
    const v = (e.target as HTMLInputElement).value;
    this.mappings.update((m) => m.map((row, idx) => (idx === i ? { ...row, [field]: v } : row)));
  }
  protected saveMappings(): void {
    const clean = this.mappings().filter((m) => m.source.trim() && m.target.trim());
    this.mappings.set(clean);
    void this.svc.configure(this.id(), { mappings: clean });
  }
  protected sync(): void {
    void this.svc.sync(this.id());
  }
  protected test(): void {
    void this.svc.test(this.id());
  }
  protected async disconnect(): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'integrations.confirm.disconnectTitle',
      messageKey: 'integrations.confirm.disconnectMessage',
      params: { name: this.def()?.name ?? '' },
      confirmKey: 'integrations.disconnect',
      danger: true,
    });
    if (ok) await this.svc.disconnect(this.id());
  }
}
