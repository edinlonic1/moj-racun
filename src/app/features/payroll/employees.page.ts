import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { today } from '../../core/data/dates';
import { ClientEmployee } from '../../core/data/models';
import { parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { Scale, UserX } from 'lucide';
import { IconComponent, registerIcons } from '../../shared/ui/icon';

registerIcons({ Scale, UserX });
import { AvatarComponent, DrawerComponent, EmptyStateComponent, KpiComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { csvAmount, downloadCsv } from '../accounting/export-util';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { PayrollService } from './payroll.service';

@Component({
  selector: 'app-employees-page',
  imports: [...I18N_PIPES, ReactiveFormsModule, PageHeaderComponent, KpiComponent, EmptyStateComponent, DrawerComponent, AvatarComponent, IconComponent, PaginationComponent, SearchInputComponent, SortHeaderComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'payroll.employees.title' | t" [subtitle]="'payroll.employees.subtitle' | t">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><app-icon name="download" [size]="15" />{{ 'common.exportCsv' | t }}</button>
        <button type="button" class="btn btn-primary" (click)="openForm()"><app-icon name="user-plus" [size]="15" />{{ 'payroll.employees.add' | t }}</button>
      </app-page-header>

      <div class="card mb-4"><div class="card-body pt-4 flex flex-wrap items-end gap-3">
        <app-work-filter [showPeriod]="false" />
        <div class="min-w-64 flex-1 max-w-sm"><label class="label">{{ 'common.search' | t }}</label>
          <app-search-input [value]="table.query()" [placeholder]="'payroll.employees.search' | t" (valueChange)="table.setQuery($event)" /></div>
        <label class="inline-flex items-center gap-2 text-[13px] pb-2"><input type="checkbox" [checked]="showInactive()" (change)="showInactive.set(!showInactive())" />{{ 'payroll.employees.showInactive' | t }}</label>
      </div></div>

      <div class="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
        <app-kpi [label]="'payroll.employees.activeCount' | t" [value]="activeCount()" icon="users" />
        <app-kpi [label]="'payroll.employees.grossTotal' | t" [value]="(grossTotal() | money)" icon="banknote" tone="info" />
        <app-kpi [label]="'payroll.employees.avgGross' | t" [value]="(avgGross() | money)" icon="scale" tone="neutral" />
      </div>

      <div class="card">
        <div class="overflow-x-auto"><table class="table">
          <thead><tr>
            <th><app-sort-header key="name" [table]="table">{{ 'common.name' | t }}</app-sort-header></th>
            <th><app-sort-header key="position" [table]="table">{{ 'payroll.employees.position' | t }}</app-sort-header></th>
            <th class="num"><app-sort-header key="gross" [table]="table">{{ 'payroll.gross' | t }}</app-sort-header></th>
            <th><app-sort-header key="start" [table]="table">{{ 'payroll.employees.startDate' | t }}</app-sort-header></th>
            <th>{{ 'common.status' | t }}</th>
            <th class="w-28 text-right">{{ 'common.actions' | t }}</th>
          </tr></thead>
          <tbody>
            @for (e of table.rows(); track e.id) {
              <tr [class.opacity-60]="!e.active">
                <td><div class="flex items-center gap-2"><app-avatar [name]="e.name" [size]="26" /><span class="font-medium">{{ e.name }}</span></div></td>
                <td>{{ e.position }}</td>
                <td class="num">{{ e.grossSalary | money }}</td>
                <td class="tabular">{{ e.startDate | date }}</td>
                <td><span class="badge" [class]="e.active ? 'badge-success' : 'badge-neutral'">{{ (e.active ? 'payroll.employees.active' : 'payroll.employees.inactive') | t }}</span></td>
                <td class="text-right whitespace-nowrap">
                  <button type="button" class="btn-icon" (click)="openForm(e)" [attr.aria-label]="'common.edit' | t"><app-icon name="pencil" /></button>
                  @if (e.active) {
                    <button type="button" class="btn-icon" (click)="deactivate(e)" [attr.aria-label]="'payroll.employees.deactivate' | t"><app-icon name="user-x" /></button>
                  } @else {
                    <button type="button" class="btn-icon" (click)="reactivate(e)" [attr.aria-label]="'payroll.employees.reactivate' | t"><app-icon name="rotate-ccw" /></button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table></div>
        @if (table.total() === 0) {
          <app-empty icon="users" [title]="'payroll.employees.empty' | t" [message]="'payroll.employees.emptyHint' | t"><button type="button" class="btn btn-primary" (click)="openForm()">{{ 'payroll.employees.add' | t }}</button></app-empty>
        }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-drawer [(open)]="drawer" [title]="(editing() ? 'payroll.employees.edit' : 'payroll.employees.add') | t" [subtitle]="clientName()" [width]="480">
        <form [formGroup]="form" class="grid gap-4" (ngSubmit)="save()">
          <div><label class="label" for="pe-name">{{ 'common.name' | t }}</label>
            <input id="pe-name" class="input" formControlName="name" [class.invalid]="bad('name')" />
            @if (bad('name')) { <div class="field-error">{{ 'common.required' | t }}</div> }</div>
          <div><label class="label" for="pe-pos">{{ 'payroll.employees.position' | t }}</label>
            <input id="pe-pos" class="input" formControlName="position" [class.invalid]="bad('position')" />
            @if (bad('position')) { <div class="field-error">{{ 'common.required' | t }}</div> }</div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="label" for="pe-gross">{{ 'payroll.employees.grossMonthly' | t }}</label>
              <input id="pe-gross" class="input text-right tabular" inputmode="decimal" formControlName="gross" placeholder="0,00" [class.invalid]="bad('gross')" />
              @if (bad('gross')) { <div class="field-error">{{ 'common.invalidAmount' | t }}</div> }</div>
            <div><label class="label" for="pe-start">{{ 'payroll.employees.startDate' | t }}</label>
              <input id="pe-start" type="date" class="input" formControlName="startDate" [class.invalid]="bad('startDate')" />
              @if (bad('startDate')) { <div class="field-error">{{ 'common.required' | t }}</div> }</div>
          </div>
          <label class="inline-flex items-center gap-2 text-[13px]"><input type="checkbox" formControlName="active" />{{ 'payroll.employees.active' | t }}</label>
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="drawer.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="save()">{{ 'common.save' | t }}</button>
        </div>
      </app-drawer>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeesPage {
  private readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  private readonly svc = inject(PayrollService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly showInactive = signal(true);
  protected readonly drawer = signal(false);
  protected readonly editing = signal<ClientEmployee | null>(null);
  protected readonly submitted = signal(false);
  protected readonly clientName = computed(() => this.data.client(this.ctx.single())?.name ?? '');
  private readonly rows = computed(() =>
    this.data.clientEmployees().filter((e) => e.clientId === this.ctx.single() && (this.showInactive() || e.active)),
  );
  protected readonly table = createTable(this.rows, {
    search: (e) => `${e.name} ${e.position}`,
    sort: { name: (e) => e.name, position: (e) => e.position, gross: (e) => e.grossSalary, start: (e) => e.startDate },
    initialSort: ['name', 'asc'],
    pageSize: 10,
  });
  private readonly active = computed(() => this.rows().filter((e) => e.active));
  protected readonly activeCount = computed(() => this.active().length);
  protected readonly grossTotal = computed(() => this.active().reduce((s, e) => s + e.grossSalary, 0));
  protected readonly avgGross = computed(() => (this.active().length ? Math.round(this.grossTotal() / this.active().length) : 0));

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    position: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    gross: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, (c) => ((parseMoney(String(c.value ?? '')) ?? 0) > 0 ? null : { amount: true })],
    }),
    startDate: new FormControl(today(), { nonNullable: true, validators: [Validators.required] }),
    active: new FormControl(true, { nonNullable: true }),
  });

  protected bad(n: keyof typeof this.form.controls): boolean {
    return this.submitted() && this.form.controls[n].invalid;
  }

  protected openForm(e?: ClientEmployee): void {
    this.editing.set(e ?? null);
    this.submitted.set(false);
    this.form.reset({
      name: e?.name ?? '',
      position: e?.position ?? '',
      gross: e ? (e.grossSalary / 100).toFixed(2).replace('.', ',') : '',
      startDate: e?.startDate ?? today(),
      active: e?.active ?? true,
    });
    this.drawer.set(true);
  }

  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.svc.saveEmployee({
      id: this.editing()?.id,
      clientId: this.editing()?.clientId ?? this.ctx.single(),
      name: v.name.trim(),
      position: v.position.trim(),
      grossSalary: parseMoney(v.gross) ?? 0,
      startDate: v.startDate,
      active: v.active,
    });
    this.drawer.set(false);
    this.toast.success(this.editing() ? 'common.saved' : 'common.created');
  }

  protected async deactivate(e: ClientEmployee): Promise<void> {
    const ok = await this.confirm.ask({ titleKey: 'payroll.employees.deactivate', messageKey: 'payroll.employees.deactivateConfirm', params: { name: e.name }, danger: true });
    if (!ok) return;
    this.svc.setActive(e.id, false);
    this.toast.success('payroll.employees.toastDeactivated');
  }
  protected reactivate(e: ClientEmployee): void {
    this.svc.setActive(e.id, true);
    this.toast.success('payroll.employees.toastReactivated');
  }
  protected exportCsv(): void {
    downloadCsv('employees.csv', [
      ['name', 'position', 'gross', 'start', 'active'],
      ...this.table.filtered().map((e) => [e.name, e.position, csvAmount(e.grossSalary), e.startDate, e.active ? 1 : 0]),
    ]);
  }
}
