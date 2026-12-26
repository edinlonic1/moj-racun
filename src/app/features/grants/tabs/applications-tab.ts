import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { fromCents, parseMoney } from '../../../core/data/money';
import { GrantApplication, ApplicationStatus } from '../../../core/data/models';
import { ScopedData } from '../../../core/data/scoped-data';
import { I18N_PIPES } from '../../../core/i18n/pipes';
import { ToastService } from '../../../core/ui/ui.services';
import { AvatarComponent, DrawerComponent, EmptyStateComponent } from '../../../shared/ui/primitives';
import { IconComponent } from '../../../shared/ui/icon';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge';
import { APPLICATION_STATUSES, GrantsService } from '../grants.service';

const COLUMN_TONE: Record<ApplicationStatus, string> = {
  interested: 'var(--subtle)',
  eligibility: 'var(--info)',
  preparing: 'var(--accent)',
  submitted: 'var(--warning)',
  approved: 'var(--success)',
  rejected: 'var(--danger)',
};

@Component({
  selector: 'app-applications-tab',
  imports: [
    ...I18N_PIPES,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    AvatarComponent,
    DrawerComponent,
    EmptyStateComponent,
    IconComponent,
    StatusBadgeComponent,
  ],
  template: `
    <div class="card p-3 flex flex-wrap items-end gap-3">
      <label class="block"><span class="label">{{ 'common.assignee' | t }}</span>
        <select class="select w-52" [ngModel]="assignee()" (ngModelChange)="assignee.set($event)">
          <option value="">{{ 'common.allEmployees' | t }}</option>
          @for (e of g.employees(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }
        </select></label>
      <label class="block"><span class="label">{{ 'common.search' | t }}</span>
        <input class="input w-64" type="search" [placeholder]="'grants.apps.search' | t" [ngModel]="query()" (ngModelChange)="query.set($event)" /></label>
      <p class="text-xs text-muted ml-auto max-w-sm">{{ 'grants.apps.hint' | t }}</p>
    </div>

    <div class="mt-4 flex gap-3 overflow-x-auto pb-3">
      @for (col of columns(); track col.status) {
        <section class="w-[272px] shrink-0 rounded-xl bg-surface-2 border border-line flex flex-col"
          (dragover)="$event.preventDefault()" (drop)="drop(col.status)" [attr.aria-label]="'status.application.' + col.status | t">
          <header class="px-3 py-2.5 flex items-center justify-between border-b border-line">
            <span class="inline-flex items-center gap-2 text-[13px] font-semibold"><span class="size-2 rounded-full" [style.background]="col.tone"></span>{{ 'status.application.' + col.status | t }}</span>
            <span class="badge badge-neutral tabular">{{ col.items.length }}</span>
          </header>
          <div class="p-2 space-y-2 min-h-24">
            @for (a of col.items; track a.id) {
              <article class="card p-3 cursor-grab active:cursor-grabbing" draggable="true" (dragstart)="dragId.set(a.id)" (dragend)="dragId.set(null)">
                <button type="button" class="text-left w-full" (click)="open(a)">
                  <div class="text-[13px] font-semibold text-fg leading-snug">{{ g.title(a.grantId) }}</div>
                  <div class="text-xs text-muted mt-1 truncate">{{ clientName(a.clientId) }}</div>
                </button>
                <div class="mt-2 flex items-center justify-between text-xs">
                  <span class="tabular font-medium">{{ a.amountRequested | money: 'BAM' : true }}</span>
                  <span class="inline-flex items-center gap-1.5 text-subtle">
                    @if (a.clientNotified) { <app-icon name="bell-ring" [size]="13" [attr.title]="'grants.apps.notifiesClient' | t" /> }
                    <app-avatar [name]="employeeName(a.assigneeId)" [size]="20" />
                  </span>
                </div>
                <select class="select !h-7 !text-xs mt-2" [attr.aria-label]="'grants.apps.moveTo' | t" [ngModel]="a.status" (ngModelChange)="g.moveApplication(a.id, $event, a.clientNotified)">
                  @for (s of statuses; track s) { <option [value]="s">{{ 'status.application.' + s | t }}</option> }
                </select>
              </article>
            }
          </div>
        </section>
      }
    </div>
    @if (g.applications().length === 0) {
      <div class="card"><app-empty icon="file-text" [title]="'grants.apps.empty' | t" [message]="'grants.apps.emptyHint' | t" /></div>
    }

    <app-drawer [(open)]="drawerOpen" [title]="g.title(current()?.grantId ?? '')" [subtitle]="clientName(current()?.clientId ?? '')" [width]="520">
      @if (current(); as a) {
        <div class="space-y-4">
          <div class="flex items-center gap-2"><app-status domain="application" [value]="a.status" />
            <a class="text-xs text-accent hover:underline" [routerLink]="['/grants', a.grantId]" (click)="drawerOpen.set(false)">{{ 'grants.apps.openGrant' | t }}</a>
            <a class="text-xs text-accent hover:underline" [routerLink]="['/clients', a.clientId]" (click)="drawerOpen.set(false)">{{ 'grants.apps.openClient' | t }}</a></div>
          <form [formGroup]="form" (ngSubmit)="save()" class="space-y-3">
            <div><label class="label" for="ga-status">{{ 'common.status' | t }}</label>
              <select id="ga-status" class="select" [ngModel]="a.status" [ngModelOptions]="{ standalone: true }" (ngModelChange)="moveFromDrawer(a, $event)">
                @for (s of statuses; track s) { <option [value]="s">{{ 'status.application.' + s | t }}</option> }
              </select></div>
            <div><label class="label" for="ga-assignee">{{ 'common.assignee' | t }}</label>
              <select id="ga-assignee" class="select" formControlName="assigneeId">
                @for (e of g.employees(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }
              </select></div>
            <div><label class="label" for="ga-amount">{{ 'grants.apps.amountRequested' | t }} (KM)</label>
              <input id="ga-amount" class="input" formControlName="amount" inputmode="decimal" [class.invalid]="form.controls.amount.invalid && form.controls.amount.touched" />
              @if (form.controls.amount.invalid && form.controls.amount.touched) { <p class="field-error">{{ 'common.invalidAmount' | t }}</p> }</div>
            <div><label class="label" for="ga-notes">{{ 'common.notes' | t }}</label>
              <textarea id="ga-notes" class="textarea" formControlName="notes"></textarea></div>
            <label class="inline-flex items-center gap-2 text-[13px]"><input type="checkbox" formControlName="clientNotified" />{{ 'grants.apps.notifyOnMove' | t }}</label>
            <div class="flex justify-end"><button type="submit" class="btn btn-primary"><app-icon name="save" [size]="15" />{{ 'common.save' | t }}</button></div>
          </form>
          <div>
            <h3 class="text-[11px] font-semibold uppercase tracking-wide text-subtle mb-2">{{ 'grants.apps.history' | t }}</h3>
            <ol class="space-y-2 border-l border-line pl-4">
              @for (h of historyDesc(a); track h.at + h.status) {
                <li class="relative text-[12.5px]"><span class="absolute -left-[21px] top-1 size-2 rounded-full bg-accent"></span>
                  <app-status domain="application" [value]="h.status" /> <span class="text-subtle">{{ h.at | datetime }} · {{ h.actor }}</span></li>
              }
            </ol>
          </div>
        </div>
      }
    </app-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationsTab {
  protected readonly g = inject(GrantsService);
  private readonly data = inject(ScopedData);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly statuses = APPLICATION_STATUSES;
  protected readonly assignee = signal('');
  protected readonly query = signal('');
  protected readonly dragId = signal<string | null>(null);
  protected readonly drawerOpen = signal(false);
  private readonly currentId = signal<string | null>(null);
  protected readonly current = computed(() => this.g.applications().find((a) => a.id === this.currentId()));

  protected readonly form = this.fb.nonNullable.group({
    assigneeId: ['', Validators.required],
    amount: ['', [Validators.required, (c: { value: string }) => (parseMoney(c.value) === null ? { amount: true } : null)]],
    notes: [''],
    clientNotified: [false],
  });

  protected readonly columns = computed(() => {
    const q = this.query().trim().toLowerCase();
    const as = this.assignee();
    const apps = this.g
      .applications()
      .filter(
        (a) =>
          (!as || a.assigneeId === as) &&
          (!q || (this.g.title(a.grantId) + ' ' + this.clientName(a.clientId)).toLowerCase().includes(q)),
      );
    return APPLICATION_STATUSES.map((status) => ({
      status,
      tone: COLUMN_TONE[status],
      items: apps.filter((a) => a.status === status).sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)),
    }));
  });

  protected clientName(id: string): string {
    return this.data.client(id)?.name ?? '—';
  }
  protected employeeName(id: string): string {
    return this.data.employee(id)?.name ?? '—';
  }
  protected historyDesc(a: GrantApplication) {
    return [...a.history].reverse();
  }

  protected drop(status: ApplicationStatus): void {
    const id = this.dragId();
    this.dragId.set(null);
    const a = this.g.applications().find((x) => x.id === id);
    if (a) this.g.moveApplication(a.id, status, a.clientNotified);
  }

  protected open(a: GrantApplication): void {
    this.currentId.set(a.id);
    this.form.reset({
      assigneeId: a.assigneeId,
      amount: String(fromCents(a.amountRequested)),
      notes: a.notes,
      clientNotified: a.clientNotified,
    });
    this.drawerOpen.set(true);
  }

  protected moveFromDrawer(a: GrantApplication, status: ApplicationStatus): void {
    this.g.moveApplication(a.id, status, this.form.controls.clientNotified.value);
  }

  protected save(): void {
    const a = this.current();
    this.form.markAllAsTouched();
    if (!a || this.form.invalid) return;
    const v = this.form.getRawValue();
    this.g.updateApplication(a.id, {
      assigneeId: v.assigneeId,
      amountRequested: parseMoney(v.amount) ?? a.amountRequested,
      notes: v.notes,
      clientNotified: v.clientNotified,
    });
    this.toast.success('common.saved');
  }
}
