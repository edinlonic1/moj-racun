import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore } from '../../core/data/demo-store';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { NoticeComponent } from '../../shared/ui/primitives';
import { IconComponent } from '../../shared/ui/icon';

@Component({
  selector: 'app-settings-office',
  imports: [ReactiveFormsModule, NoticeComponent, IconComponent, ...I18N_PIPES],
  template: `
    @if (!canEdit()) {
      <div class="mb-4"><app-notice tone="info">{{ 'settings.office.readOnly' | t }}</app-notice></div>
    }
    <form [formGroup]="form" (ngSubmit)="save()" class="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <section class="card lg:col-span-2">
        <div class="card-header"><h2 class="card-title">{{ 'settings.office.details' | t }}</h2></div>
        <div class="card-body grid gap-4 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label class="label" for="of-name">{{ 'settings.office.name' | t }}</label>
            <input id="of-name" class="input" formControlName="name" />
            @if (bad('name')) { <p class="field-error">{{ 'common.required' | t }}</p> }
          </div>
          <div class="sm:col-span-2">
            <label class="label" for="of-addr">{{ 'settings.office.address' | t }}</label>
            <input id="of-addr" class="input" formControlName="address" />
            @if (bad('address')) { <p class="field-error">{{ 'common.required' | t }}</p> }
          </div>
          <div>
            <label class="label" for="of-city">{{ 'settings.office.city' | t }}</label>
            <input id="of-city" class="input" formControlName="city" />
            @if (bad('city')) { <p class="field-error">{{ 'common.required' | t }}</p> }
          </div>
          <div>
            <label class="label" for="of-jib">JIB</label>
            <input id="of-jib" class="input tabular" formControlName="jib" inputmode="numeric" maxlength="13" />
            @if (bad('jib')) { <p class="field-error">{{ 'common.invalidJib' | t }}</p> }
          </div>
          <div>
            <label class="label" for="of-mail">{{ 'common.email' | t }}</label>
            <input id="of-mail" class="input" type="email" formControlName="email" />
            @if (bad('email')) { <p class="field-error">{{ 'common.invalidEmail' | t }}</p> }
          </div>
          <div>
            <label class="label" for="of-phone">{{ 'common.phone' | t }}</label>
            <input id="of-phone" class="input" formControlName="phone" />
          </div>
        </div>
        @if (canEdit()) {
          <div class="flex justify-end gap-2 px-5 py-3 border-t border-line">
            <button type="button" class="btn btn-secondary" (click)="reset()">{{ 'common.cancel' | t }}</button>
            <button type="submit" class="btn btn-primary" [disabled]="!form.dirty">{{ 'common.save' | t }}</button>
          </div>
        }
      </section>

      <section class="card self-start">
        <div class="card-header"><h2 class="card-title">{{ 'settings.office.branding' | t }}</h2></div>
        <div class="card-body space-y-4">
          <div class="flex items-center gap-3">
            <span
              class="inline-flex size-14 items-center justify-center rounded-xl text-white text-xl font-bold"
              [style.background]="form.controls.brandColor.value"
              >{{ (form.controls.name.value || '?')[0] }}</span
            >
            <button type="button" class="btn btn-secondary btn-sm" [disabled]="!canEdit()" (click)="toast.info('settings.office.logoSimulated')">
              <app-icon name="upload" [size]="14" /> {{ 'settings.office.uploadLogo' | t }}
            </button>
          </div>
          <div>
            <label class="label" for="of-color">{{ 'settings.office.brandColor' | t }}</label>
            <div class="flex items-center gap-2">
              <input id="of-color" type="color" formControlName="brandColor" class="h-9 w-12 rounded-md border border-line bg-surface p-1 cursor-pointer" />
              <span class="tabular text-[13px] text-muted uppercase">{{ form.controls.brandColor.value }}</span>
            </div>
            <p class="mt-2 text-xs text-subtle">{{ 'settings.office.brandHint' | t }}</p>
          </div>
        </div>
      </section>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfficeTab {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly session = inject(SessionService);
  private readonly store = inject(DemoStore);
  private readonly workflow = inject(WorkflowService);
  protected readonly toast = inject(ToastService);

  protected readonly canEdit = () => this.session.allowed('settings.manage');
  protected readonly form = this.fb.group({
    name: ['', Validators.required],
    address: ['', Validators.required],
    city: ['', Validators.required],
    jib: ['', [Validators.required, Validators.pattern(/^\d{13}$/)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    brandColor: ['#1e3a8a'],
  });

  constructor() {
    effect(() => {
      const o = this.session.office();
      this.form.reset({ ...o }, { emitEvent: false });
      if (this.canEdit()) this.form.enable({ emitEvent: false });
      else this.form.disable({ emitEvent: false });
    });
  }

  protected bad(name: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected reset(): void {
    this.form.reset({ ...this.session.office() });
  }

  protected save(): void {
    if (!this.canEdit()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const id = this.session.officeId();
    this.store.update('offices', (list) => list.map((o) => (o.id === id ? { ...o, ...value } : o)));
    this.workflow.audit('settings.office.update', value.name);
    this.form.markAsPristine();
    this.toast.success('common.saved');
  }
}
