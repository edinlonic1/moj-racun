import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { addDays, today } from '../../core/data/dates';
import { Absence } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, ModalComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { absenceDays } from './payroll.logic';
import { PayrollService } from './payroll.service';

const TYPES: Absence['type'][] = ['vacation', 'sick', 'unpaid', 'other'];
const STATUSES: Absence['status'][] = ['requested', 'approved', 'rejected'];

@Component({
  selector: 'app-absences-page',
  imports: [...I18N_PIPES, ReactiveFormsModule, PageHeaderComponent, EmptyStateComponent, ModalComponent, IconComponent, StatusBadgeComponent, PaginationComponent, SearchInputComponent, SortHeaderComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'payroll.absences.title' | t" [subtitle]="'payroll.absences.subtitle' | t">
        <button type="button" class="btn btn-primary" (click)="openNew()"><app-icon name="plus" [size]="15" />{{ 'payroll.absences.request' | t }}</button>
      </app-page-header>

      <div class="card mb-4"><div class="card-body pt-4 flex flex-wrap items-end gap-3">
        <app-work-filter [allowAll]="true" [showPeriod]="false" />
        <div><label class="label" for="ab-type">{{ 'common.type' | t }}</label>
          <select id="ab-type" class="select" (change)="fType.set(val($event)); table.page.set(1)"><option value="">{{ 'common.all' | t }}</option>@for (x of types; track x) { <option [value]="x">{{ 'enums.absenceType.' + x | t }}</option> }</select></div>
        <div><label class="label" for="ab-status">{{ 'common.status' | t }}</label>
          <select id="ab-status" class="select" (change)="fStatus.set(val($event)); table.page.set(1)"><option value="">{{ 'common.all' | t }}</option>@for (x of statuses; track x) { <option [value]="x">{{ 'status.absence.' + x | t }}</option> }</select></div>
        <div class="min-w-56"><label class="label">{{ 'common.search' | t }}</label><app-search-input [value]="table.query()" [placeholder]="'payroll.absences.search' | t" (valueChange)="table.setQuery($event)" /></div>
      </div></div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">{{ 'payroll.absences.strip' | t }}</div>
          <span class="text-xs text-muted">{{ 'payroll.absences.stripHint' | t }}</span></div>
        <div class="card-body overflow-x-auto">
          <div class="flex gap-1 min-w-max">
            @for (d of strip(); track d.date) {
              <div class="w-9 text-center" [title]="(d.date | date) + ': ' + d.n">
                <div class="text-[10px] text-subtle">{{ d.wd }}</div>
                <div class="h-9 rounded-md flex items-center justify-center text-xs font-semibold tabular"
                  [class]="d.weekend ? 'bg-surface-2 text-subtle' : d.n ? 'bg-accent text-white' : 'bg-surface-3 text-muted'"
                  [class.ring-2]="d.date === todayIso" [class.ring-accent]="d.date === todayIso">{{ d.n || '' }}</div>
                <div class="text-[10px] text-subtle tabular">{{ d.day }}</div>
              </div>
            }
          </div>
        </div>
      </div>

      <div class="card">
        <div class="overflow-x-auto"><table class="table">
          <thead><tr>
            <th><app-sort-header key="emp" [table]="table">{{ 'common.employee' | t }}</app-sort-header></th>
            <th><app-sort-header key="client" [table]="table">{{ 'common.client' | t }}</app-sort-header></th>
            <th><app-sort-header key="type" [table]="table">{{ 'common.type' | t }}</app-sort-header></th>
            <th><app-sort-header key="from" [table]="table">{{ 'common.from' | t }}</app-sort-header></th>
            <th>{{ 'common.to' | t }}</th>
            <th class="num">{{ 'payroll.absences.days' | t }}</th>
            <th><app-sort-header key="status" [table]="table">{{ 'common.status' | t }}</app-sort-header></th>
            <th class="text-right">{{ 'common.actions' | t }}</th>
          </tr></thead>
          <tbody>
            @for (r of table.rows(); track r.a.id) {
              <tr>
                <td class="font-medium">{{ r.emp }}</td><td>{{ r.client }}</td>
                <td>{{ 'enums.absenceType.' + r.a.type | t }}</td>
                <td class="tabular">{{ r.a.from | date }}</td><td class="tabular">{{ r.a.to | date }}</td>
                <td class="num">{{ r.days }}</td>
                <td><app-status domain="absence" [value]="r.a.status" /></td>
                <td class="text-right whitespace-nowrap">
                  @if (r.a.status === 'requested') {
                    <button type="button" class="btn btn-ghost btn-sm text-success" (click)="decide(r.a.id, 'approved')"><app-icon name="check" [size]="14" />{{ 'payroll.absences.approve' | t }}</button>
                    <button type="button" class="btn btn-ghost btn-sm text-danger" (click)="decide(r.a.id, 'rejected')"><app-icon name="x" [size]="14" />{{ 'payroll.absences.reject' | t }}</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table></div>
        @if (table.total() === 0) { <app-empty icon="calendar-days" [title]="'payroll.absences.empty' | t" /> }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-modal [(open)]="modal" size="md" [title]="'payroll.absences.request' | t">
        <form [formGroup]="form" class="grid grid-cols-2 gap-3" (ngSubmit)="save()">
          <div class="col-span-2"><label class="label" for="an-client">{{ 'common.client' | t }}</label>
            <select id="an-client" class="select" formControlName="clientId" (change)="form.controls.employeeId.setValue('')">
              @for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select></div>
          <div class="col-span-2"><label class="label" for="an-emp">{{ 'common.employee' | t }}</label>
            <select id="an-emp" class="select" formControlName="employeeId" [class.invalid]="bad('employeeId')">
              <option value="">{{ 'common.select' | t }}</option>
              @for (e of employeesOf(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }</select>
            @if (bad('employeeId')) { <div class="field-error">{{ 'common.required' | t }}</div> }</div>
          <div class="col-span-2"><label class="label" for="an-type">{{ 'common.type' | t }}</label>
            <select id="an-type" class="select" formControlName="type">@for (x of types; track x) { <option [value]="x">{{ 'enums.absenceType.' + x | t }}</option> }</select></div>
          <div><label class="label" for="an-from">{{ 'common.from' | t }}</label><input id="an-from" type="date" class="input" formControlName="from" [class.invalid]="bad('from')" /></div>
          <div><label class="label" for="an-to">{{ 'common.to' | t }}</label><input id="an-to" type="date" class="input" formControlName="to" [class.invalid]="bad('to') || rangeBad()" />
            @if (rangeBad()) { <div class="field-error">{{ 'payroll.absences.rangeError' | t }}</div> }</div>
          @if (!rangeBad() && form.controls.from.value && form.controls.to.value) {
            <div class="col-span-2 text-xs text-muted">{{ 'payroll.absences.workingDays' | t: { n: previewDays() } }}</div>
          }
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="modal.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="save()">{{ 'payroll.absences.submit' | t }}</button>
        </div>
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AbsencesPage {
  private readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  private readonly svc = inject(PayrollService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly types = TYPES;
  protected readonly statuses = STATUSES;
  protected readonly todayIso = today();
  protected readonly fType = signal('');
  protected readonly fStatus = signal('');
  protected readonly modal = signal(false);
  protected readonly submitted = signal(false);
  protected readonly clients = this.data.activeClients;

  private readonly all = computed(() => {
    const emps = new Map(this.data.clientEmployees().map((e) => [e.id, e.name]));
    const clients = new Map(this.data.clients().map((c) => [c.id, c.name]));
    const only = this.ctx.listClient();
    return this.data
      .absences()
      .filter((a) => (only === 'all' || a.clientId === only) && (!this.fType() || a.type === this.fType()) && (!this.fStatus() || a.status === this.fStatus()))
      .map((a) => ({ a, emp: emps.get(a.employeeId) ?? '—', client: clients.get(a.clientId) ?? '—', days: absenceDays(a.from, a.to) }));
  });
  protected readonly table = createTable(this.all, {
    search: (r) => `${r.emp} ${r.client}`,
    sort: { emp: (r) => r.emp, client: (r) => r.client, type: (r) => r.a.type, from: (r) => r.a.from, status: (r) => r.a.status },
    initialSort: ['from', 'desc'],
    pageSize: 10,
  });

  protected readonly strip = computed(() => {
    const start = today();
    const abs = this.all().filter((r) => r.a.status !== 'rejected');
    const wd = this.i18n.lang() === 'en-US' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['N', 'P', 'U', 'S', 'Č', 'P', 'S'];
    return Array.from({ length: 28 }, (_, i) => {
      const date = addDays(start, i);
      const dow = new Date(date + 'T12:00:00Z').getUTCDay();
      return {
        date,
        day: Number(date.slice(8)),
        wd: wd[dow],
        weekend: dow === 0 || dow === 6,
        n: abs.filter((r) => r.a.from <= date && date <= r.a.to).length,
      };
    });
  });

  protected readonly form = new FormGroup({
    clientId: new FormControl('', { nonNullable: true }),
    employeeId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    type: new FormControl<Absence['type']>('vacation', { nonNullable: true }),
    from: new FormControl(today(), { nonNullable: true, validators: [Validators.required] }),
    to: new FormControl(today(), { nonNullable: true, validators: [Validators.required] }),
  });
  private readonly formTick = signal(0);
  protected readonly employeesOf = computed(() =>
    this.data.clientEmployees().filter((e) => e.clientId === (this.formTick() >= 0 ? this.form.controls.clientId.value : '') && e.active),
  );

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.formTick.update((n) => n + 1));
  }

  protected val(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }
  protected bad(n: 'employeeId' | 'from' | 'to'): boolean {
    return this.submitted() && this.form.controls[n].invalid;
  }
  protected rangeBad(): boolean {
    this.formTick();
    return this.form.controls.to.value < this.form.controls.from.value;
  }
  protected previewDays(): number {
    this.formTick();
    return absenceDays(this.form.controls.from.value, this.form.controls.to.value);
  }
  protected openNew(): void {
    this.submitted.set(false);
    this.form.reset({ clientId: this.ctx.single(), employeeId: '', type: 'vacation', from: today(), to: today() });
    this.modal.set(true);
  }
  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.rangeBad()) return;
    const v = this.form.getRawValue();
    this.svc.requestAbsence({ clientId: v.clientId, employeeId: v.employeeId, type: v.type, from: v.from, to: v.to });
    this.modal.set(false);
    this.toast.success('payroll.absences.toastRequested');
  }
  protected decide(id: string, status: 'approved' | 'rejected'): void {
    this.svc.decideAbsence(id, status);
    this.toast.success(status === 'approved' ? 'payroll.absences.toastApproved' : 'payroll.absences.toastRejected');
  }
}
