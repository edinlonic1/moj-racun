import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { addMonths, monthName, today } from '../../core/data/dates';
import { ObligationType, TaxDeadline } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, KpiComponent, ModalComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { TaxService } from './tax.service';
import { deadlineStatus, lastDayOf } from './tax.logic';

type View = 'list' | 'calendar';
type EffStatus = TaxDeadline['status'] | 'overdue';
const TYPES: ObligationType[] = ['pdv_return', 'mip_1023', 'gip_1022', 'cit_return', 'annual_statements', 'statistics'];
const STATUSES: EffStatus[] = ['pending', 'in_progress', 'submitted', 'overdue'];

interface Row {
  d: TaxDeadline;
  client: string;
  responsible: string;
  status: EffStatus;
}

@Component({
  selector: 'app-tax-calendar-page',
  imports: [...I18N_PIPES, PageHeaderComponent, NoticeComponent, KpiComponent, EmptyStateComponent, ModalComponent, IconComponent, StatusBadgeComponent, PaginationComponent, SearchInputComponent, SortHeaderComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'tax.calendar.title' | t" [subtitle]="'tax.calendar.subtitle' | t">
        <div class="tabs">
          <button type="button" class="tab" [class.active]="view() === 'list'" (click)="view.set('list')"><app-icon name="list" [size]="14" /> {{ 'tax.calendar.list' | t }}</button>
          <button type="button" class="tab" [class.active]="view() === 'calendar'" (click)="view.set('calendar')"><app-icon name="calendar-days" [size]="14" /> {{ 'tax.calendar.month' | t }}</button>
        </div>
      </app-page-header>
      <div class="mb-4"><app-notice tone="info">{{ 'tax.calendar.reminderNotice' | t }}</app-notice></div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        @for (s of statuses; track s) {
          <app-kpi [label]="'status.deadline.' + s | t" [value]="counts()[s]" [icon]="s === 'overdue' ? 'alarm-clock' : s === 'submitted' ? 'check-circle-2' : s === 'in_progress' ? 'loader-2' : 'clock'" [tone]="s === 'overdue' ? 'danger' : s === 'submitted' ? 'success' : s === 'in_progress' ? 'info' : 'neutral'" />
        }
      </div>

      <div class="card mb-4"><div class="card-body pt-4 grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div class="col-span-2 lg:col-span-1"><label class="label">{{ 'common.search' | t }}</label><app-search-input [value]="table.query()" [placeholder]="'tax.calendar.search' | t" (valueChange)="table.setQuery($event)" /></div>
        <div><label class="label" for="tc-client">{{ 'common.client' | t }}</label>
          <select id="tc-client" class="select" (change)="fClient.set(val($event)); table.page.set(1)"><option value="">{{ 'common.allClients' | t }}</option>@for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select></div>
        <div><label class="label" for="tc-type">{{ 'common.type' | t }}</label>
          <select id="tc-type" class="select" (change)="fType.set(val($event)); table.page.set(1)"><option value="">{{ 'common.all' | t }}</option>@for (o of types; track o) { <option [value]="o">{{ 'enums.obligation.' + o | t }}</option> }</select></div>
        <div><label class="label" for="tc-resp">{{ 'common.assignee' | t }}</label>
          <select id="tc-resp" class="select" (change)="fResp.set(val($event)); table.page.set(1)"><option value="">{{ 'common.allEmployees' | t }}</option>@for (e of employees(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }</select></div>
        <div><label class="label" for="tc-status">{{ 'common.status' | t }}</label>
          <select id="tc-status" class="select" (change)="fStatus.set(val($event)); table.page.set(1)"><option value="">{{ 'common.all' | t }}</option>@for (s of statuses; track s) { <option [value]="s">{{ 'status.deadline.' + s | t }}</option> }</select></div>
      </div></div>

      @if (view() === 'list') {
        @if (selected().size) {
          <div class="card mb-3 px-4 py-2.5 flex items-center gap-3 bg-accent-soft">
            <span class="text-[13px] font-medium">{{ 'tax.calendar.selected' | t: { n: selected().size } }}</span>
            <button type="button" class="btn btn-primary btn-sm" (click)="bulkSubmit()"><app-icon name="check-check" [size]="14" />{{ 'tax.calendar.bulkSubmit' | t }}</button>
            <button type="button" class="btn btn-ghost btn-sm" (click)="selected.set(emptySet)">{{ 'common.cancel' | t }}</button>
          </div>
        }
        <div class="card">
          <div class="overflow-x-auto"><table class="table">
            <thead><tr>
              <th class="w-9"><input type="checkbox" [checked]="allChecked()" (change)="toggleAll($event)" [attr.aria-label]="'common.all' | t" /></th>
              <th><app-sort-header key="due" [table]="table">{{ 'common.dueDate' | t }}</app-sort-header></th>
              <th><app-sort-header key="type" [table]="table">{{ 'common.type' | t }}</app-sort-header></th>
              <th><app-sort-header key="client" [table]="table">{{ 'common.client' | t }}</app-sort-header></th>
              <th><app-sort-header key="period" [table]="table">{{ 'common.period' | t }}</app-sort-header></th>
              <th><app-sort-header key="resp" [table]="table">{{ 'common.assignee' | t }}</app-sort-header></th>
              <th><app-sort-header key="status" [table]="table">{{ 'common.status' | t }}</app-sort-header></th>
            </tr></thead>
            <tbody>
              @for (r of table.rows(); track r.d.id) {
                <tr>
                  <td><input type="checkbox" [checked]="selected().has(r.d.id)" (change)="toggle(r.d.id)" [attr.aria-label]="r.client" /></td>
                  <td class="tabular whitespace-nowrap" [class.text-danger]="r.status === 'overdue'">{{ r.d.dueDate | date }}</td>
                  <td>{{ 'enums.obligation.' + r.d.type | t }}</td>
                  <td>{{ r.client }}</td>
                  <td class="tabular">{{ r.d.period }}</td>
                  <td>
                    <select class="select h-8 py-0 text-xs w-40" [attr.aria-label]="'common.assignee' | t" (change)="assign(r.d.id, val($event))">
                      @for (e of employees(); track e.id) { <option [value]="e.id" [selected]="e.id === r.d.responsibleId">{{ e.name }}</option> }
                    </select>
                  </td>
                  <td>
                    <div class="flex items-center gap-2">
                      <app-status domain="deadline" [value]="r.status" />
                      <select class="select h-8 py-0 text-xs w-32" [attr.aria-label]="'common.status' | t" (change)="setStatus(r.d.id, val($event))">
                        @for (s of settable; track s) { <option [value]="s" [selected]="s === r.d.status">{{ 'status.deadline.' + s | t }}</option> }
                      </select>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table></div>
          @if (table.total() === 0) { <app-empty icon="calendar-days" [title]="'common.noResults' | t" /> }
          <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
        </div>
      } @else {
        <div class="card">
          <div class="card-header">
            <button type="button" class="btn-icon" (click)="shift(-1)" [attr.aria-label]="'common.previous' | t"><app-icon name="chevron-left" /></button>
            <div class="card-title capitalize">{{ monthTitle() }}</div>
            <button type="button" class="btn-icon" (click)="shift(1)" [attr.aria-label]="'common.next' | t"><app-icon name="chevron-right" /></button>
          </div>
          <div class="grid grid-cols-7 text-center text-[11px] uppercase tracking-wide text-muted border-b border-line">
            @for (w of weekdays(); track w) { <div class="py-2">{{ w }}</div> }
          </div>
          <div class="grid grid-cols-7">
            @for (cell of cells(); track cell.key) {
              <div class="min-h-24 border-b border-r border-line p-1.5 text-xs" [class.bg-surface-2]="!cell.day" [class.bg-accent-soft]="cell.date === todayIso">
                @if (cell.day) {
                  <div class="font-semibold mb-1" [class.text-accent]="cell.date === todayIso">{{ cell.day }}</div>
                  @for (r of cell.items.slice(0, 3); track r.d.id) {
                    <button type="button" class="block w-full text-left truncate rounded px-1.5 py-0.5 mb-0.5 cursor-pointer" [class]="chip(r.status)" (click)="focus.set(r)">{{ r.client }}</button>
                  }
                  @if (cell.items.length > 3) {
                    <button type="button" class="text-muted hover:text-fg cursor-pointer" (click)="dayList.set(cell.items)">+{{ cell.items.length - 3 }} {{ 'common.more' | t }}</button>
                  }
                }
              </div>
            }
          </div>
        </div>
      }

      <app-modal [open]="!!focus()" (openChange)="focus.set(null)" size="sm" [title]="focus() ? ('enums.obligation.' + focus()!.d.type | t) : ''" [subtitle]="focus()?.client ?? ''">
        @if (focus(); as r) {
          <dl class="grid grid-cols-2 gap-y-2 text-[13px]">
            <dt class="text-muted">{{ 'common.period' | t }}</dt><dd class="tabular">{{ r.d.period }}</dd>
            <dt class="text-muted">{{ 'common.dueDate' | t }}</dt><dd class="tabular">{{ r.d.dueDate | date }}</dd>
            <dt class="text-muted">{{ 'common.status' | t }}</dt><dd><app-status domain="deadline" [value]="r.status" /></dd>
          </dl>
          <div class="grid grid-cols-2 gap-3 mt-4">
            <div><label class="label" for="fm-st">{{ 'common.status' | t }}</label>
              <select id="fm-st" class="select" (change)="setStatus(r.d.id, val($event))">@for (s of settable; track s) { <option [value]="s" [selected]="s === r.d.status">{{ 'status.deadline.' + s | t }}</option> }</select></div>
            <div><label class="label" for="fm-rs">{{ 'common.assignee' | t }}</label>
              <select id="fm-rs" class="select" (change)="assign(r.d.id, val($event))">@for (e of employees(); track e.id) { <option [value]="e.id" [selected]="e.id === r.d.responsibleId">{{ e.name }}</option> }</select></div>
          </div>
        }
        <div footer class="contents"><button type="button" class="btn btn-secondary" (click)="focus.set(null)">{{ 'common.close' | t }}</button></div>
      </app-modal>

      <app-modal [open]="!!dayList()" (openChange)="dayList.set(null)" size="sm" [title]="'tax.calendar.dayList' | t">
        <ul class="divide-y divide-line">
          @for (r of dayList() ?? []; track r.d.id) {
            <li class="py-2"><button type="button" class="w-full text-left cursor-pointer flex justify-between gap-2 text-[13px]" (click)="dayList.set(null); focus.set(r)"><span>{{ r.client }} · {{ 'enums.obligation.' + r.d.type | t }}</span><app-status domain="deadline" [value]="r.status" /></button></li>
          }
        </ul>
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxCalendarPage {
  private readonly data = inject(ScopedData);
  private readonly svc = inject(TaxService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18nService);

  protected readonly types = TYPES;
  protected readonly statuses = STATUSES;
  protected readonly settable: TaxDeadline['status'][] = ['pending', 'in_progress', 'submitted'];
  protected readonly todayIso = today();
  protected readonly emptySet = new Set<string>();
  protected readonly view = signal<View>('list');
  protected readonly fClient = signal('');
  protected readonly fType = signal('');
  protected readonly fResp = signal('');
  protected readonly fStatus = signal('');
  protected readonly selected = signal<Set<string>>(new Set());
  protected readonly focus = signal<Row | null>(null);
  protected readonly dayList = signal<Row[] | null>(null);
  protected readonly month = signal(today().slice(0, 7));
  protected readonly clients = this.data.activeClients;
  protected readonly employees = this.data.employees;

  private readonly all = computed<Row[]>(() => {
    const names = new Map(this.data.clients().map((c) => [c.id, c.name]));
    const emps = new Map(this.data.employees().map((e) => [e.id, e.name]));
    return this.data.taxDeadlines().map((d) => ({
      d,
      client: names.get(d.clientId) ?? '—',
      responsible: emps.get(d.responsibleId) ?? '—',
      status: deadlineStatus(d),
    }));
  });
  protected readonly filtered = computed(() =>
    this.all().filter(
      (r) =>
        (!this.fClient() || r.d.clientId === this.fClient()) &&
        (!this.fType() || r.d.type === this.fType()) &&
        (!this.fResp() || r.d.responsibleId === this.fResp()) &&
        (!this.fStatus() || r.status === this.fStatus()),
    ),
  );
  protected readonly table = createTable(this.filtered, {
    search: (r) => `${r.client} ${r.d.period} ${this.i18n.t('enums.obligation.' + r.d.type)}`,
    sort: {
      due: (r) => r.d.dueDate,
      type: (r) => r.d.type,
      client: (r) => r.client,
      period: (r) => r.d.period,
      resp: (r) => r.responsible,
      status: (r) => r.status,
    },
    initialSort: ['due', 'asc'],
    pageSize: 12,
  });
  protected readonly counts = computed(() => {
    const c: Record<EffStatus, number> = { pending: 0, in_progress: 0, submitted: 0, overdue: 0 };
    for (const r of this.filtered()) c[r.status]++;
    return c;
  });
  protected readonly allChecked = computed(
    () => this.table.rows().length > 0 && this.table.rows().every((r) => this.selected().has(r.d.id)),
  );

  protected readonly monthTitle = computed(
    () => `${monthName(this.month(), this.i18n.lang())} ${this.month().slice(0, 4)}`,
  );
  protected readonly weekdays = computed(() =>
    this.i18n.lang() === 'en-US' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned'],
  );
  protected readonly cells = computed(() => {
    const m = this.month();
    const first = new Date(`${m}-01T12:00:00Z`).getUTCDay();
    const lead = (first + 6) % 7;
    const days = Number(lastDayOf(m).slice(8));
    const byDay = new Map<string, Row[]>();
    for (const r of this.filtered()) byDay.set(r.d.dueDate, [...(byDay.get(r.d.dueDate) ?? []), r]);
    const out: { key: string; day: number; date: string; items: Row[] }[] = [];
    for (let i = 0; i < lead; i++) out.push({ key: `l${i}`, day: 0, date: '', items: [] });
    for (let d = 1; d <= days; d++) {
      const date = `${m}-${String(d).padStart(2, '0')}`;
      out.push({ key: date, day: d, date, items: byDay.get(date) ?? [] });
    }
    while (out.length % 7) out.push({ key: `t${out.length}`, day: 0, date: '', items: [] });
    return out;
  });

  protected val(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }
  protected chip(s: EffStatus): string {
    return { pending: 'bg-surface-3 text-fg', in_progress: 'bg-info-soft text-info', submitted: 'bg-success-soft text-success', overdue: 'bg-danger-soft text-danger' }[s];
  }
  protected shift(n: number): void {
    this.month.set(addMonths(this.month() + '-01', n).slice(0, 7));
  }
  protected toggle(id: string): void {
    this.selected.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  }
  protected toggleAll(e: Event): void {
    const on = (e.target as HTMLInputElement).checked;
    this.selected.update((s) => {
      const n = new Set(s);
      for (const r of this.table.rows()) on ? n.add(r.d.id) : n.delete(r.d.id);
      return n;
    });
  }
  protected setStatus(id: string, status: string): void {
    this.svc.setStatus([id], status as TaxDeadline['status']);
    this.refocus(id);
    this.toast.success('tax.calendar.toast.status');
  }
  protected assign(id: string, empId: string): void {
    this.svc.setResponsible(id, empId);
    this.refocus(id);
    this.toast.success('tax.calendar.toast.assigned');
  }
  private refocus(id: string): void {
    if (this.focus()?.d.id === id) this.focus.set(this.all().find((r) => r.d.id === id) ?? null);
  }
  protected async bulkSubmit(): Promise<void> {
    const ids = [...this.selected()];
    const ok = await this.confirm.ask({ titleKey: 'tax.calendar.bulkTitle', messageKey: 'tax.calendar.bulkConfirm', params: { n: ids.length } });
    if (!ok) return;
    this.svc.setStatus(ids, 'submitted');
    this.selected.set(new Set());
    this.toast.success('tax.calendar.toast.bulk', { n: ids.length });
  }
}
