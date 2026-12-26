import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Partner } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, ModalComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import {
  PaginationComponent,
  SearchInputComponent,
  SortHeaderComponent,
  createTable,
} from '../../shared/ui/table';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { partnerStats } from './invoicing.logic';
import { InvoicingService } from './invoicing.service';

@Component({
  selector: 'app-partners-page',
  imports: [
    ...I18N_PIPES,
    ReactiveFormsModule,
    RouterLink,
    PageHeaderComponent,
    EmptyStateComponent,
    ModalComponent,
    IconComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    WorkFilterComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="(isCustomers() ? 'invoicing.partners.customers' : 'invoicing.partners.suppliers') | t" [subtitle]="'invoicing.partners.subtitle' | t">
        <button type="button" class="btn btn-primary" (click)="openForm(null)">
          <app-icon name="user-plus" [size]="15" />{{ (isCustomers() ? 'invoicing.partners.addCustomer' : 'invoicing.partners.addSupplier') | t }}
        </button>
      </app-page-header>
      <div class="card mb-4">
        <div class="card-body pt-4 flex flex-wrap items-end gap-3">
          <app-work-filter [allowAll]="true" [showPeriod]="false" />
          <div class="min-w-56 flex-1 max-w-xs">
            <label class="label">{{ 'common.search' | t }}</label>
            <app-search-input [placeholder]="'invoicing.partners.searchPh' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" />
          </div>
        </div>
      </div>
      <div class="card">
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th><app-sort-header key="name" [table]="table">{{ 'common.name' | t }}</app-sort-header></th>
                <th>JIB</th>
                @if (ctx.listClient() === 'all') {
                  <th>{{ 'common.client' | t }}</th>
                }
                <th>{{ 'invoicing.partners.city' | t }}</th>
                <th>{{ 'common.email' | t }}</th>
                <th class="num"><app-sort-header key="count" [table]="table">{{ 'invoicing.partners.invoices' | t }}</app-sort-header></th>
                <th class="num"><app-sort-header key="turnover" [table]="table">{{ 'invoicing.partners.turnover' | t }}</app-sort-header></th>
                <th class="num"><app-sort-header key="open" [table]="table">{{ 'invoicing.partners.open' | t }}</app-sort-header></th>
                <th class="w-12"></th>
              </tr>
            </thead>
            <tbody>
              @for (r of table.rows(); track r.p.id) {
                <tr>
                  <td class="font-medium">{{ r.p.name }}</td>
                  <td class="tabular">{{ r.p.jib }}</td>
                  @if (ctx.listClient() === 'all') {
                    <td class="text-muted max-w-44 truncate">{{ r.client }}</td>
                  }
                  <td>{{ r.p.city || '—' }}</td>
                  <td>{{ r.p.email || '—' }}</td>
                  <td class="num">
                    <a class="text-accent hover:underline" [routerLink]="isCustomers() ? '/invoicing/sales' : '/invoicing/purchases'">{{ r.stats.count }}</a>
                  </td>
                  <td class="num">{{ r.stats.turnover | money }}</td>
                  <td class="num" [class.text-danger]="r.stats.open > 0">{{ r.stats.open | money }}</td>
                  <td>
                    <button type="button" class="btn-icon size-8" [attr.aria-label]="'common.edit' | t" (click)="openForm(r.p)"><app-icon name="pencil" [size]="14" /></button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (table.total() === 0) {
          <app-empty icon="users" [title]="'common.noResults' | t" />
        }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-modal [(open)]="formOpen" size="md" [title]="(editingId() ? 'invoicing.partners.edit' : (isCustomers() ? 'invoicing.partners.addCustomer' : 'invoicing.partners.addSupplier')) | t">
        <form [formGroup]="form" class="grid grid-cols-2 gap-3" (ngSubmit)="save()">
          <div class="col-span-2">
            <label class="label" for="pf-client">{{ 'common.client' | t }}</label>
            <select id="pf-client" class="select" formControlName="clientId">
              @for (c of clients(); track c.id) {
                <option [value]="c.id">{{ c.name }}</option>
              }
            </select>
          </div>
          <div class="col-span-2">
            <label class="label" for="pf-name">{{ 'common.name' | t }}</label>
            <input id="pf-name" class="input" formControlName="name" [class.invalid]="submitted() && form.controls.name.invalid" />
            @if (submitted() && form.controls.name.invalid) {
              <div class="field-error">{{ 'common.required' | t }}</div>
            }
          </div>
          <div>
            <label class="label" for="pf-jib">JIB</label>
            <input id="pf-jib" class="input tabular" formControlName="jib" inputmode="numeric" [class.invalid]="submitted() && form.controls.jib.invalid" />
            @if (submitted() && form.controls.jib.invalid) {
              <div class="field-error">{{ 'common.invalidJib' | t }}</div>
            }
          </div>
          <div>
            <label class="label" for="pf-city">{{ 'invoicing.partners.city' | t }}</label>
            <input id="pf-city" class="input" formControlName="city" />
          </div>
          <div class="col-span-2">
            <label class="label" for="pf-email">{{ 'common.email' | t }}</label>
            <input id="pf-email" type="email" class="input" formControlName="email" [class.invalid]="submitted() && form.controls.email.invalid" />
            @if (submitted() && form.controls.email.invalid) {
              <div class="field-error">{{ 'common.invalidEmail' | t }}</div>
            }
          </div>
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="formOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="save()">{{ 'common.save' | t }}</button>
        </div>
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnersPage {
  protected readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  private readonly svc = inject(InvoicingService);
  private readonly toast = inject(ToastService);
  private readonly kind = toSignal(
    inject(ActivatedRoute).data.pipe(map((d) => d['kind'] as Partner['kind'])),
    { initialValue: 'customer' as Partner['kind'] },
  );
  protected readonly isCustomers = computed(() => this.kind() === 'customer');
  protected readonly clients = this.data.activeClients;
  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly submitted = signal(false);

  private readonly rows = computed(() => {
    const cid = this.ctx.listClient();
    const invoices = this.data.invoices();
    return this.data
      .partners()
      .filter((p) => p.kind === this.kind() && (cid === 'all' || p.clientId === cid))
      .map((p) => ({ p, client: this.data.client(p.clientId)?.name ?? '', stats: partnerStats(invoices, p.id) }));
  });
  protected readonly table = createTable(this.rows, {
    search: (r) => `${r.p.name} ${r.p.jib} ${r.p.city} ${r.client}`,
    sort: {
      name: (r) => r.p.name,
      count: (r) => r.stats.count,
      turnover: (r) => r.stats.turnover,
      open: (r) => r.stats.open,
    },
    initialSort: ['name', 'asc'],
    pageSize: 15,
  });

  protected readonly form = new FormGroup({
    clientId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
    jib: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{13}$/)] }),
    city: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true, validators: Validators.email }),
  });

  protected openForm(p: Partner | null): void {
    this.editingId.set(p?.id ?? null);
    this.submitted.set(false);
    this.form.reset({
      clientId: p?.clientId ?? this.ctx.single(),
      name: p?.name ?? '',
      jib: p?.jib ?? '',
      city: p?.city ?? '',
      email: p?.email ?? '',
    });
    this.form.controls.clientId[p ? 'disable' : 'enable']();
    this.formOpen.set(true);
  }

  protected save(): void {
    this.submitted.set(true);
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.svc.savePartner({
      id: this.editingId() ?? undefined,
      clientId: v.clientId,
      kind: this.kind(),
      name: v.name.trim(),
      jib: v.jib,
      city: v.city.trim(),
      email: v.email.trim(),
    });
    this.formOpen.set(false);
    this.toast.success(this.editingId() ? 'common.saved' : 'common.created');
  }
}
