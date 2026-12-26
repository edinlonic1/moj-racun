import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { addDays, addMonths, today } from '../../core/data/dates';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { I18nService } from '../../core/i18n/i18n.service';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, ModalComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { dayLabel, monthGrid, monthTitle, weekDays, weekdayShort } from './calendar-logic';
import { CalEvent, CalendarService, EVENT_TYPES, EventType, TONE_CLASS } from './calendar.service';

type View = 'month' | 'week' | 'agenda';

@Component({
  selector: 'app-calendar-page',
  imports: [
    ...I18N_PIPES,
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    ModalComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    StatusBadgeComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'calendar.title' | t" [subtitle]="'calendar.subtitle' | t">
        <button type="button" class="btn btn-primary" (click)="openNew()">
          <app-icon name="plus" /> {{ 'calendar.newEvent' | t }}
        </button>
      </app-page-header>

      <div class="card">
        <div class="flex flex-wrap items-center gap-2 p-3 border-b border-line">
          <button type="button" class="btn btn-secondary btn-sm" (click)="anchor.set(today)">{{ 'common.today' | t }}</button>
          <button type="button" class="btn-icon" (click)="move(-1)" [attr.aria-label]="'common.previous' | t"><app-icon name="chevron-left" /></button>
          <button type="button" class="btn-icon" (click)="move(1)" [attr.aria-label]="'common.next' | t"><app-icon name="chevron-right" /></button>
          <h2 class="text-[15px] font-semibold capitalize mx-1">{{ title() }}</h2>
          <div class="flex-1"></div>
          <div class="tabs border-0">
            @for (v of views; track v) {
              <button type="button" class="tab" [class.active]="view() === v" (click)="view.set(v)">{{ 'calendar.view.' + v | t }}</button>
            }
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 p-3 border-b border-line">
          @for (ty of types; track ty) {
            <button type="button" class="chip" [class.active]="activeTypes().has(ty)" [attr.aria-pressed]="activeTypes().has(ty)" (click)="toggleType(ty)">
              <span class="size-2 rounded-full" [class]="dot[ty]"></span>{{ 'calendar.type.' + ty | t }}
            </button>
          }
          <div class="flex-1"></div>
          <select class="select !w-auto" [value]="employeeId()" (change)="employeeId.set($any($event.target).value)" [attr.aria-label]="'common.employee' | t">
            <option value="">{{ 'common.allEmployees' | t }}</option>
            @for (e of data.employees(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }
          </select>
        </div>

        @if (view() === 'month') {
          <div class="overflow-x-auto">
          <div class="min-w-[640px]">
          <div class="grid grid-cols-7 border-b border-line text-[11px] font-semibold uppercase tracking-wide text-subtle">
            @for (d of weekHeader(); track d) { <div class="px-2 py-2">{{ d }}</div> }
          </div>
          <div class="grid grid-cols-7">
            @for (c of grid(); track c.date) {
              <div
                class="min-h-[96px] border-b border-r border-line p-1.5 [&:nth-child(7n)]:border-r-0"
                [class.bg-surface-2]="!c.inMonth"
              >
                <button type="button" class="size-6 rounded-full text-xs font-medium inline-flex items-center justify-center cursor-pointer"
                  [class]="c.date === today ? 'bg-accent text-white' : c.inMonth ? 'text-fg hover:bg-surface-3' : 'text-subtle'"
                  (click)="anchor.set(c.date); view.set('week')">{{ +c.date.slice(8) }}</button>
                <div class="mt-1 space-y-0.5">
                  @for (e of byDate().get(c.date)?.slice(0, 3); track e.id) {
                    <button type="button" class="w-full text-left truncate rounded px-1.5 py-0.5 text-[11px] font-medium cursor-pointer" [class]="tone[e.tone]" (click)="selected.set(e)">{{ e.title }}</button>
                  }
                  @if ((byDate().get(c.date)?.length ?? 0) > 3) {
                    <button type="button" class="text-[11px] text-muted px-1 hover:text-fg cursor-pointer" (click)="anchor.set(c.date); view.set('agenda')">
                      {{ 'calendar.more' | t: { n: (byDate().get(c.date)?.length ?? 0) - 3 } }}
                    </button>
                  }
                </div>
              </div>
            }
          </div>
          </div>
          </div>
        }

        @if (view() === 'week') {
          <div class="grid grid-cols-1 md:grid-cols-7">
            @for (d of week(); track d) {
              <div class="min-h-[120px] md:min-h-[200px] border-b md:border-r border-line p-2 md:[&:nth-child(7n)]:border-r-0">
                <div class="text-xs font-semibold mb-2" [class.text-accent]="d === today">{{ wd(d) }} {{ +d.slice(8) }}.</div>
                <div class="space-y-1">
                  @for (e of byDate().get(d); track e.id) {
                    <button type="button" class="w-full text-left rounded px-2 py-1 text-[11.5px] font-medium cursor-pointer" [class]="tone[e.tone]" (click)="selected.set(e)">
                      <span class="block truncate">{{ e.title }}</span><span class="block truncate opacity-75 font-normal">{{ e.subtitle }}</span>
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        }

        @if (view() === 'agenda') {
          @for (g of agenda(); track g.date) {
            <div class="px-4 py-3 border-b border-line last:border-0">
              <div class="text-xs font-semibold uppercase tracking-wide mb-2" [class.text-accent]="g.date === today">{{ day(g.date) }}</div>
              <div class="space-y-1.5">
                @for (e of g.events; track e.id) {
                  <button type="button" class="w-full flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-left hover:bg-surface-2 cursor-pointer" (click)="selected.set(e)">
                    <span class="size-2.5 rounded-full shrink-0" [class]="dot[e.type]"></span>
                    <span class="flex-1 min-w-0"><span class="block text-[13px] font-medium truncate">{{ e.title }}</span><span class="block text-xs text-muted truncate">{{ e.subtitle }}</span></span>
                    <span class="text-[11px] text-subtle shrink-0">{{ 'calendar.type.' + e.type | t }}</span>
                  </button>
                }
              </div>
            </div>
          } @empty {
            <app-empty icon="calendar-days" [title]="'calendar.emptyAgenda' | t" />
          }
        }
      </div>
    </div>

    <app-modal [open]="!!selected()" (openChange)="!$event && selected.set(null)" size="sm" [title]="selected()?.title ?? ''" [subtitle]="selected() ? ('calendar.type.' + selected()!.type | t) : ''">
      @if (selected(); as e) {
        <dl class="space-y-2.5 text-[13px]">
          <div class="flex justify-between gap-3"><dt class="text-muted">{{ 'common.date' | t }}</dt><dd class="font-medium tabular">{{ e.date | date }}</dd></div>
          @if (e.subtitle) { <div class="flex justify-between gap-3"><dt class="text-muted">{{ 'common.client' | t }}</dt><dd class="font-medium text-right">{{ e.subtitle }}</dd></div> }
          @if (e.employeeId) { <div class="flex justify-between gap-3"><dt class="text-muted">{{ 'common.assignee' | t }}</dt><dd class="font-medium">{{ data.employee(e.employeeId)?.name }}</dd></div> }
          @if (e.status) { <div class="flex justify-between gap-3"><dt class="text-muted">{{ 'common.status' | t }}</dt><dd><app-status [domain]="e.status.domain" [value]="e.status.value" /></dd></div> }
        </dl>
      }
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="selected.set(null)">{{ 'common.close' | t }}</button>
        @if (selected(); as e) {
          <a class="btn btn-primary" [routerLink]="e.link" [queryParams]="e.linkParams" (click)="selected.set(null)">{{ 'calendar.openItem' | t }} <app-icon name="arrow-right" /></a>
        }
      </div>
    </app-modal>

    <app-modal [(open)]="newOpen" size="sm" [title]="'calendar.newEvent' | t" [subtitle]="'calendar.newEventHint' | t">
      <form [formGroup]="form" id="cal-new" (ngSubmit)="create()" class="space-y-3">
        <div>
          <label class="label" for="ce-title">{{ 'calendar.fieldTitle' | t }} *</label>
          <input id="ce-title" class="input" formControlName="title" [class.invalid]="form.controls.title.invalid && form.controls.title.touched" />
          @if (form.controls.title.invalid && form.controls.title.touched) { <div class="field-error">{{ 'common.required' | t }}</div> }
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label" for="ce-date">{{ 'common.date' | t }} *</label>
            <input id="ce-date" type="date" class="input" formControlName="date" />
          </div>
          <div>
            <label class="label" for="ce-as">{{ 'common.assignee' | t }}</label>
            <select id="ce-as" class="select" formControlName="assigneeId">
              @for (e of data.employees(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }
            </select>
          </div>
        </div>
      </form>
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="newOpen.set(false)">{{ 'common.cancel' | t }}</button>
        <button type="submit" form="cal-new" class="btn btn-primary">{{ 'common.create' | t }}</button>
      </div>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarPage {
  protected readonly cal = inject(CalendarService);
  protected readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);
  private readonly session = inject(SessionService);
  private readonly workflow = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  protected readonly today = today();
  protected readonly views: View[] = ['month', 'week', 'agenda'];
  protected readonly types = EVENT_TYPES;
  protected readonly tone = TONE_CLASS;
  protected readonly dot: Record<EventType, string> = {
    tax: 'bg-danger',
    task: 'bg-accent',
    grant: 'bg-warning',
    payroll: 'bg-info',
  };
  protected readonly view = signal<View>('month');
  protected readonly anchor = signal(today());
  protected readonly activeTypes = signal<Set<EventType>>(new Set(EVENT_TYPES));
  protected readonly employeeId = signal('');
  protected readonly selected = signal<CalEvent | null>(null);
  protected readonly newOpen = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    title: ['', Validators.required],
    date: [today(), Validators.required],
    assigneeId: [''],
  });

  protected readonly filtered = computed(() =>
    this.cal
      .events()
      .filter(
        (e) =>
          this.activeTypes().has(e.type) && (!this.employeeId() || e.employeeId === this.employeeId()),
      ),
  );
  protected readonly byDate = computed(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of this.filtered()) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  });
  protected readonly grid = computed(() => monthGrid(this.anchor()));
  protected readonly week = computed(() => weekDays(this.anchor()));
  protected readonly weekHeader = computed(() =>
    weekDays('2026-01-05').map((d) => weekdayShort(d, this.i18n.lang())),
  );
  protected readonly title = computed(() => {
    if (this.view() === 'week') {
      const w = this.week();
      return `${w[0].slice(8)}.${w[0].slice(5, 7)}. – ${w[6].slice(8)}.${w[6].slice(5, 7)}.${w[6].slice(0, 4)}`;
    }
    return monthTitle(this.anchor(), this.i18n.lang());
  });
  /** Agenda: events of the anchor month, grouped by day. */
  protected readonly agenda = computed(() => {
    const from = this.anchor().slice(0, 7) + '-01';
    const to = addMonths(from, 1);
    return [...this.byDate().entries()]
      .filter(([d]) => d >= from && d < to)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, events]) => ({ date, events }));
  });

  protected wd(d: string): string {
    return weekdayShort(d, this.i18n.lang());
  }
  protected day(d: string): string {
    return dayLabel(d, this.i18n.lang());
  }

  protected move(dir: 1 | -1): void {
    this.anchor.update((a) => (this.view() === 'week' ? addDays(a, 7 * dir) : addMonths(a, dir)));
  }
  protected toggleType(t: EventType): void {
    this.activeTypes.update((s) => {
      const n = new Set(s);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });
  }

  protected openNew(): void {
    this.form.reset({
      title: '',
      date: this.anchor(),
      assigneeId: this.session.employeeId() ?? this.data.employees()[0]?.id ?? '',
    });
    this.newOpen.set(true);
  }

  protected create(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.workflow.createTask({
      clientId: null,
      title: v.title,
      description: this.i18n.t('calendar.reminderDesc'),
      assigneeId: v.assigneeId,
      priority: 'medium',
      dueDate: v.date,
      source: 'manual',
    });
    this.newOpen.set(false);
    this.toast.success('calendar.created');
  }
}
