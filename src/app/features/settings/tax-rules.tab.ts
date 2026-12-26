import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore, newId } from '../../core/data/demo-store';
import { TaxRule } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { validateTaxRule } from './tax-rules.logic';

@Component({
  selector: 'app-settings-tax-rules',
  imports: [
    ReactiveFormsModule, EmptyStateComponent, ModalComponent, NoticeComponent, IconComponent,
    PaginationComponent, SearchInputComponent, SortHeaderComponent, ...I18N_PIPES,
  ],
  template: `
    <div class="mb-4"><app-notice tone="warning">{{ 'settings.tax.notice' | t }}</app-notice></div>
    <section class="card">
      <div class="card-header gap-3 flex-wrap">
        <h2 class="card-title">{{ 'settings.tax.title' | t }}</h2>
        <div class="flex items-center gap-2 ml-auto">
          <app-search-input class="w-56" [placeholder]="'common.search' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" />
          <button type="button" class="btn btn-primary" [disabled]="!canManage()" (click)="openForm(null)">
            <app-icon name="plus" [size]="15" /> {{ 'settings.tax.add' | t }}
          </button>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="table">
          <thead>
            <tr>
              <th><app-sort-header key="code" [table]="table">{{ 'settings.tax.code' | t }}</app-sort-header></th>
              <th><app-sort-header key="name" [table]="table">{{ 'common.name' | t }}</app-sort-header></th>
              <th class="text-right"><app-sort-header key="rate" [table]="table">{{ 'settings.tax.rate' | t }}</app-sort-header></th>
              <th><app-sort-header key="from" [table]="table">{{ 'settings.tax.validFrom' | t }}</app-sort-header></th>
              <th><app-sort-header key="to" [table]="table">{{ 'settings.tax.validTo' | t }}</app-sort-header></th>
              <th class="text-right">{{ 'common.actions' | t }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of table.rows(); track r.id) {
              <tr>
                <td><span class="badge badge-neutral tabular">{{ r.code }}</span></td>
                <td>{{ r.name | lt }}</td>
                <td class="num">{{ r.rate | num: 1 }} %</td>
                <td class="tabular">{{ r.validFrom | date }}</td>
                <td class="tabular">{{ r.validTo ? (r.validTo | date) : ('settings.tax.openEnded' | t) }}</td>
                <td class="text-right">
                  <button type="button" class="btn btn-ghost btn-sm" [disabled]="!canManage()" (click)="openForm(r)">
                    <app-icon name="pencil" [size]="14" /> {{ 'common.edit' | t }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6"><app-empty icon="percent" [title]="'common.noResults' | t" /></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
    </section>

    <app-modal [(open)]="formOpen" [title]="(editing() ? 'settings.tax.edit' : 'settings.tax.add') | t" size="md">
      <form [formGroup]="form" (ngSubmit)="save()" id="tax-form" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="tx-code">{{ 'settings.tax.code' | t }}</label>
          <input id="tx-code" class="input tabular uppercase" formControlName="code" [readOnly]="!!editing()" />
          @if (bad('code')) { <p class="field-error">{{ 'common.required' | t }}</p> }
        </div>
        <div>
          <label class="label" for="tx-rate">{{ 'settings.tax.rate' | t }} (%)</label>
          <input id="tx-rate" class="input" type="number" step="0.5" min="0" max="100" formControlName="rate" />
          @if (bad('rate')) { <p class="field-error">{{ 'settings.tax.rateInvalid' | t }}</p> }
        </div>
        <div>
          <label class="label" for="tx-bs">{{ 'settings.tax.nameBs' | t }}</label>
          <input id="tx-bs" class="input" formControlName="nameBs" />
          @if (bad('nameBs')) { <p class="field-error">{{ 'common.required' | t }}</p> }
        </div>
        <div>
          <label class="label" for="tx-en">{{ 'settings.tax.nameEn' | t }}</label>
          <input id="tx-en" class="input" formControlName="nameEn" />
          @if (bad('nameEn')) { <p class="field-error">{{ 'common.required' | t }}</p> }
        </div>
        <div>
          <label class="label" for="tx-from">{{ 'settings.tax.validFrom' | t }}</label>
          <input id="tx-from" class="input" type="date" formControlName="validFrom" />
          @if (bad('validFrom')) { <p class="field-error">{{ 'common.required' | t }}</p> }
        </div>
        <div>
          <label class="label" for="tx-to">{{ 'settings.tax.validTo' | t }}</label>
          <input id="tx-to" class="input" type="date" formControlName="validTo" />
        </div>
        @if (formError()) {
          <div class="sm:col-span-2"><app-notice tone="danger">{{ 'settings.tax.error_' + formError() | t }}</app-notice></div>
        }
      </form>
      <ng-container footer>
        <button type="button" class="btn btn-secondary" (click)="formOpen.set(false)">{{ 'common.cancel' | t }}</button>
        <button type="submit" form="tax-form" class="btn btn-primary">{{ 'common.save' | t }}</button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxRulesTab {
  private readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly workflow = inject(WorkflowService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<TaxRule | null>(null);
  protected readonly formError = signal<'range' | 'overlap' | null>(null);
  protected readonly canManage = () => this.session.allowed('settings.manage');
  protected readonly form = this.fb.group({
    code: ['', Validators.required],
    nameBs: ['', Validators.required],
    nameEn: ['', Validators.required],
    rate: [17, [Validators.required, Validators.min(0), Validators.max(100)]],
    validFrom: ['', Validators.required],
    validTo: [''],
  });
  protected readonly table = createTable(computed(() => this.data.taxRules()), {
    search: (r) => `${r.code} ${r.name.bs} ${r.name.en}`,
    sort: {
      code: (r) => r.code,
      name: (r) => this.i18n.text(r.name),
      rate: (r) => r.rate,
      from: (r) => r.validFrom,
      to: (r) => r.validTo ?? '9999-12-31',
    },
    pageSize: 8,
    initialSort: ['code', 'asc'],
  });

  protected bad(n: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[n];
    return c.invalid && (c.touched || c.dirty);
  }

  protected openForm(rule: TaxRule | null): void {
    this.editing.set(rule);
    this.formError.set(null);
    this.form.reset(
      rule
        ? { code: rule.code, nameBs: rule.name.bs, nameEn: rule.name.en, rate: rule.rate, validFrom: rule.validFrom, validTo: rule.validTo ?? '' }
        : { code: '', nameBs: '', nameEn: '', rate: 17, validFrom: '', validTo: '' },
    );
    this.formOpen.set(true);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const current = this.editing();
    const rule: TaxRule = {
      id: current?.id ?? newId('tx'),
      code: v.code.trim().toUpperCase(),
      name: { bs: v.nameBs.trim(), en: v.nameEn.trim() },
      rate: Number(v.rate),
      validFrom: v.validFrom,
      validTo: v.validTo || null,
    };
    const err = validateTaxRule(rule, this.data.taxRules());
    this.formError.set(err);
    if (err) return;
    this.store.update('taxRules', (l) => (current ? l.map((r) => (r.id === rule.id ? rule : r)) : [...l, rule]));
    this.workflow.audit(current ? 'taxRule.update' : 'taxRule.create', `${rule.code} ${rule.rate}%`);
    this.formOpen.set(false);
    this.toast.success('common.saved');
  }
}
