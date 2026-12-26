import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SessionService } from '../../core/auth/session.service';
import { Account } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, ModalComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { SearchInputComponent } from '../../shared/ui/table';
import { AccountPickerComponent } from './account-picker';
import { AccountingService } from './accounting.service';

@Component({
  selector: 'app-accounts-page',
  imports: [
    ...I18N_PIPES,
    ReactiveFormsModule,
    PageHeaderComponent,
    EmptyStateComponent,
    ModalComponent,
    IconComponent,
    SearchInputComponent,
    AccountPickerComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'accounting.accounts.title' | t" [subtitle]="'accounting.accounts.subtitle' | t">
        <button type="button" class="btn btn-secondary" (click)="toggleAll()">
          <app-icon name="chevrons-up-down" [size]="15" />{{ (allOpen() ? 'accounting.accounts.collapseAll' : 'accounting.accounts.expandAll') | t }}
        </button>
        @if (canEdit()) {
          <button type="button" class="btn btn-primary" (click)="openAdd()">
            <app-icon name="plus" [size]="15" />{{ 'accounting.accounts.add' | t }}
          </button>
        }
      </app-page-header>

      <div class="card">
        <div class="p-4 border-b border-line max-w-sm">
          <app-search-input [placeholder]="'accounting.searchAccount' | t" [value]="query()" (valueChange)="query.set($event)" />
        </div>
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th>{{ 'accounting.code' | t }}</th>
                <th>{{ 'common.name' | t }}</th>
                <th>{{ 'common.type' | t }}</th>
                <th>{{ 'accounting.accounts.nature' | t }}</th>
                <th>{{ 'accounting.accounts.postable' | t }}</th>
                <th>{{ 'accounting.accounts.active' | t }}</th>
                <th class="w-12"></th>
              </tr>
            </thead>
            <tbody>
              @for (r of rows(); track r.a.code) {
                <tr [class.opacity-60]="!r.a.active">
                  <td class="tabular whitespace-nowrap" [style.paddingLeft.px]="16 + r.depth * 20">
                    @if (r.hasChildren) {
                      <button type="button" class="btn-icon size-6 mr-1 align-middle" [attr.aria-expanded]="r.open" [attr.aria-label]="'accounting.accounts.toggle' | t" (click)="toggle(r.a.code)">
                        <app-icon [name]="r.open ? 'chevron-down' : 'chevron-right'" [size]="14" />
                      </button>
                    } @else {
                      <span class="inline-block w-7"></span>
                    }
                    <span [class.font-semibold]="!r.a.postable">{{ r.a.code }}</span>
                  </td>
                  <td [class.font-semibold]="!r.a.postable">{{ r.a.name | lt }}</td>
                  <td>{{ 'enums.accountType.' + r.a.type | t }}</td>
                  <td>{{ 'accounting.accounts.' + r.a.nature | t }}</td>
                  <td>
                    @if (r.a.postable) {
                      <span class="badge badge-info">{{ 'accounting.accounts.analytic' | t }}</span>
                    } @else {
                      <span class="badge badge-neutral">{{ 'accounting.accounts.synthetic' | t }}</span>
                    }
                  </td>
                  <td>
                    <button
                      type="button"
                      role="switch"
                      class="relative h-5 w-9 rounded-full transition-colors disabled:opacity-50"
                      [class]="r.a.active ? 'bg-success' : 'bg-surface-3 border border-line-strong'"
                      [attr.aria-checked]="r.a.active"
                      [attr.aria-label]="('accounting.accounts.active' | t) + ' ' + r.a.code"
                      [disabled]="!canEdit()"
                      (click)="setActive(r.a, !r.a.active)"
                    >
                      <span class="absolute top-0.5 size-4 rounded-full bg-white shadow transition-all" [class]="r.a.active ? 'left-[18px]' : 'left-0.5'"></span>
                    </button>
                  </td>
                  <td>
                    @if (canEdit()) {
                      <button type="button" class="btn-icon size-8" [attr.aria-label]="'common.edit' | t" (click)="openEdit(r.a)">
                        <app-icon name="pencil" [size]="14" />
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (rows().length === 0) {
          <app-empty icon="book-open" [title]="'common.noResults' | t" />
        }
      </div>

      <app-modal [(open)]="addOpen" size="md" [title]="'accounting.accounts.add' | t" [subtitle]="'accounting.accounts.addHint' | t">
        <form [formGroup]="addForm" class="space-y-3" (ngSubmit)="add()">
          <div>
            <label class="label">{{ 'accounting.accounts.parent' | t }}</label>
            <app-account-picker [includeGroups]="true" [value]="addForm.controls.parent.value" (valueChange)="addForm.controls.parent.setValue($event)" [invalid]="addSubmitted() && !!parentError()" />
            @if (addSubmitted() && parentError()) {
              <div class="field-error">{{ 'accounting.accounts.err.' + parentError() | t }}</div>
            }
          </div>
          <div>
            <label class="label" for="ac-code">{{ 'accounting.code' | t }}</label>
            <input id="ac-code" class="input tabular" formControlName="code" inputmode="numeric" [class.invalid]="addSubmitted() && !!codeError()" />
            @if (addSubmitted() && codeError()) {
              <div class="field-error">{{ 'accounting.accounts.err.' + codeError() | t }}</div>
            }
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label" for="ac-bs">{{ 'accounting.accounts.nameBs' | t }}</label>
              <input id="ac-bs" class="input" formControlName="nameBs" [class.invalid]="addSubmitted() && addForm.controls.nameBs.invalid" />
            </div>
            <div>
              <label class="label" for="ac-en">{{ 'accounting.accounts.nameEn' | t }}</label>
              <input id="ac-en" class="input" formControlName="nameEn" />
            </div>
          </div>
          @if (addSubmitted() && addForm.invalid) {
            <div class="field-error">{{ 'common.required' | t }}</div>
          }
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="addOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" (click)="add()">{{ 'common.create' | t }}</button>
        </div>
      </app-modal>

      <app-modal [open]="!!editing()" (openChange)="editing.set(null)" size="sm" [title]="'accounting.accounts.edit' | t" [subtitle]="editing()?.code ?? ''">
        <form [formGroup]="editForm" class="space-y-3" (ngSubmit)="saveEdit()">
          <div>
            <label class="label" for="ae-bs">{{ 'accounting.accounts.nameBs' | t }}</label>
            <input id="ae-bs" class="input" formControlName="nameBs" />
          </div>
          <div>
            <label class="label" for="ae-en">{{ 'accounting.accounts.nameEn' | t }}</label>
            <input id="ae-en" class="input" formControlName="nameEn" />
          </div>
        </form>
        <div footer class="contents">
          <button type="button" class="btn btn-secondary" (click)="editing.set(null)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn btn-primary" [disabled]="editForm.invalid" (click)="saveEdit()">{{ 'common.save' | t }}</button>
        </div>
      </app-modal>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountsPage {
  private readonly data = inject(ScopedData);
  private readonly svc = inject(AccountingService);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);

  protected readonly canEdit = computed(() => this.session.allowed('journal.post'));
  protected readonly query = signal('');
  private readonly expanded = signal(new Set<string>(['0', '1', '2', '3', '4', '5', '6']));
  protected readonly addOpen = signal(false);
  protected readonly addSubmitted = signal(false);
  protected readonly editing = signal<Account | null>(null);

  private readonly parents = computed(() => new Set(this.data.accounts().map((a) => a.parentCode)));
  protected readonly allOpen = computed(
    () => this.expanded().size >= this.data.accounts().filter((a) => this.parents().has(a.code)).length,
  );

  protected readonly rows = computed(() => {
    const all = this.data.accounts();
    const byCode = new Map(all.map((a) => [a.code, a]));
    const q = this.query().trim().toLowerCase();
    const exp = this.expanded();
    const depth = (a: Account) => {
      let d = 0;
      for (let p = a.parentCode; p; p = byCode.get(p)?.parentCode ?? null) d++;
      return d;
    };
    let visible: Account[];
    if (q) {
      const hit = new Set<string>();
      for (const a of all) {
        if (a.code.startsWith(q) || a.name.bs.toLowerCase().includes(q) || a.name.en.toLowerCase().includes(q)) {
          for (let c: string | null = a.code; c; c = byCode.get(c)?.parentCode ?? null) hit.add(c);
        }
      }
      visible = all.filter((a) => hit.has(a.code));
    } else {
      visible = all.filter((a) => {
        for (let p = a.parentCode; p; p = byCode.get(p)?.parentCode ?? null) if (!exp.has(p)) return false;
        return true;
      });
    }
    return visible.map((a) => ({
      a,
      depth: depth(a),
      hasChildren: this.parents().has(a.code),
      open: !!q || exp.has(a.code),
    }));
  });

  protected toggle(code: string): void {
    this.expanded.update((s) => {
      const n = new Set(s);
      if (n.has(code)) n.delete(code);
      else n.add(code);
      return n;
    });
  }
  protected toggleAll(): void {
    this.expanded.set(
      this.allOpen()
        ? new Set()
        : new Set(this.data.accounts().filter((a) => this.parents().has(a.code)).map((a) => a.code)),
    );
  }
  protected setActive(a: Account, active: boolean): void {
    this.svc.updateAccount(a.code, { active });
    this.toast.success(active ? 'accounting.accounts.activated' : 'accounting.accounts.deactivated', { code: a.code });
  }

  // ----- add analytic account -----
  protected readonly addForm = new FormGroup({
    parent: new FormControl('', { nonNullable: true }),
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{3,12}$/)] }),
    nameBs: new FormControl('', { nonNullable: true, validators: Validators.required }),
    nameEn: new FormControl('', { nonNullable: true }),
  });
  private readonly addTick = signal(0);
  constructor() {
    this.addForm.valueChanges.subscribe(() => this.addTick.update((n) => n + 1));
  }
  protected readonly parentError = computed(() => {
    this.addTick();
    const code = this.addForm.controls.parent.value;
    const p = this.data.accounts().find((a) => a.code === code);
    if (!p) return 'parentMissing';
    return p.postable ? 'parentPostable' : '';
  });
  protected readonly codeError = computed(() => {
    this.addTick();
    const code = this.addForm.controls.code.value.trim();
    const parent = this.addForm.controls.parent.value;
    if (!/^\d{3,12}$/.test(code)) return 'codeFormat';
    if (this.data.accounts().some((a) => a.code === code)) return 'codeExists';
    if (parent && (!code.startsWith(parent) || code.length <= parent.length)) return 'codePrefix';
    return '';
  });

  protected openAdd(): void {
    this.addForm.reset({ parent: '', code: '', nameBs: '', nameEn: '' });
    this.addSubmitted.set(false);
    this.addOpen.set(true);
  }
  protected add(): void {
    this.addSubmitted.set(true);
    if (this.addForm.invalid || this.parentError() || this.codeError()) return;
    const v = this.addForm.getRawValue();
    const acc = this.svc.addAccount(v.code.trim(), v.parent, {
      bs: v.nameBs.trim(),
      en: v.nameEn.trim() || v.nameBs.trim(),
    });
    if (!acc) return;
    this.expanded.update((s) => new Set(s).add(v.parent));
    this.addOpen.set(false);
    this.toast.success('accounting.accounts.added', { code: acc.code });
  }

  // ----- edit names -----
  protected readonly editForm = new FormGroup({
    nameBs: new FormControl('', { nonNullable: true, validators: Validators.required }),
    nameEn: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  protected openEdit(a: Account): void {
    this.editForm.setValue({ nameBs: a.name.bs, nameEn: a.name.en });
    this.editing.set(a);
  }
  protected saveEdit(): void {
    const a = this.editing();
    if (!a || this.editForm.invalid) return;
    const v = this.editForm.getRawValue();
    this.svc.updateAccount(a.code, { name: { bs: v.nameBs.trim(), en: v.nameEn.trim() } });
    this.editing.set(null);
    this.toast.success('common.saved');
  }
}
