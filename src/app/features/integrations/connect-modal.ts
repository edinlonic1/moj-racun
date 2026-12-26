import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { IconComponent } from '../../shared/ui/icon';
import { ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { ConnectorDef, ConfigField } from './catalog';
import { IntegrationService } from './integration.service';
import { Settings } from './connectors/connector';

type Outcome = { ok: boolean; messageKey: string } | null;

/** Config form -> Test connection -> Connect. Secret values only ever live in this form and are reset afterwards. */
@Component({
  selector: 'app-connect-modal',
  imports: [...I18N_PIPES, ReactiveFormsModule, IconComponent, ModalComponent, NoticeComponent],
  template: `
    <app-modal [(open)]="open" size="md" [title]="'integrations.connect.title' | t: { name: def().name }" [subtitle]="'integrations.desc.' + def().id | t">
      <app-notice tone="warning">{{ 'integrations.simulatedNotice' | t }}</app-notice>
      <form [formGroup]="form()" class="mt-4 space-y-3.5" (ngSubmit)="connect()" autocomplete="off">
        @for (f of def().fields; track f.key) {
          <div>
            @if (f.type === 'toggle') {
              <label class="inline-flex items-center gap-2 text-[13px]"><input type="checkbox" [checked]="form().controls[f.key].value === 'true'" (change)="setToggle(f.key, $event)" />{{ 'integrations.field.' + f.key | t }}</label>
            } @else {
              <label class="label" [for]="'cf-' + f.key">{{ 'integrations.field.' + f.key | t }}@if (f.required) { <span class="text-danger"> *</span> }@if (f.secret) { <span class="ml-1.5 badge badge-neutral"><app-icon name="lock" [size]="10" />{{ 'integrations.connect.secret' | t }}</span> }</label>
              @if (f.type === 'select') {
                <select class="select" [id]="'cf-' + f.key" [formControlName]="f.key">
                  @for (o of f.options; track o) { <option [value]="o">{{ o }}</option> }
                </select>
              } @else {
                <input class="input" [id]="'cf-' + f.key" [type]="f.type === 'password' ? 'password' : 'text'" [formControlName]="f.key" [placeholder]="f.placeholder ?? ''"
                  [attr.autocomplete]="f.secret ? 'new-password' : 'off'" [class.invalid]="form().controls[f.key].invalid && form().controls[f.key].touched" />
                @if (form().controls[f.key].invalid && form().controls[f.key].touched) { <p class="field-error">{{ 'common.required' | t }}</p> }
              }
            }
          </div>
        }
        <p class="text-xs text-subtle flex gap-1.5"><app-icon name="info" [size]="13" class="mt-0.5 shrink-0" />{{ 'integrations.connect.demoHint' | t }}</p>
        @if (outcome(); as o) {
          <app-notice [tone]="o.ok ? 'success' : 'danger'">{{ 'integrations.log.' + o.messageKey | t }}</app-notice>
        }
      </form>
      <ng-container footer>
        <button type="button" class="btn btn-ghost" (click)="open.set(false)">{{ 'common.cancel' | t }}</button>
        <button type="button" class="btn btn-secondary" [disabled]="busy()" (click)="test()">
          @if (testing()) { <app-icon name="loader-2" class="animate-spin" /> } @else { <app-icon name="plug-zap" /> }
          {{ 'integrations.connect.test' | t }}</button>
        <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="connect()">
          @if (connecting()) { <app-icon name="loader-2" class="animate-spin" /> } @else { <app-icon name="link-2" /> }
          {{ 'integrations.connect.connect' | t }}</button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectModal {
  private readonly svc = inject(IntegrationService);
  readonly def = input.required<ConnectorDef>();
  readonly open = model(false);
  protected readonly testing = signal(false);
  protected readonly connecting = signal(false);
  protected readonly busy = computed(() => this.testing() || this.connecting());
  protected readonly outcome = signal<Outcome>(null);
  /** Rebuilt every time the dialog opens (also discards any secrets typed earlier). */
  protected readonly form = computed(() => {
    this.open();
    const def = this.def();
    return untracked(() => this.build(def.fields, this.svc.connection(def.id)?.settings ?? {}));
  });

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.outcome.set(null));
    });
  }

  private build(fields: ConfigField[], saved: Settings): FormGroup<Record<string, FormControl<string>>> {
    const controls: Record<string, FormControl<string>> = {};
    for (const f of fields) {
      const initial = f.secret ? '' : (saved[f.key] ?? (f.type === 'select' ? (f.options?.[0] ?? '') : f.type === 'toggle' ? 'false' : ''));
      controls[f.key] = new FormControl(initial, { nonNullable: true, validators: f.required ? [Validators.required] : [] });
    }
    return new FormGroup(controls);
  }

  protected setToggle(key: string, e: Event): void {
    this.form().controls[key].setValue((e.target as HTMLInputElement).checked ? 'true' : 'false');
  }

  private split(): { settings: Settings; secrets: Settings } {
    const settings: Settings = {};
    const secrets: Settings = {};
    for (const f of this.def().fields) (f.secret ? secrets : settings)[f.key] = this.form().controls[f.key].value;
    return { settings, secrets };
  }

  protected async test(): Promise<void> {
    this.form().markAllAsTouched();
    if (this.form().invalid) return;
    this.testing.set(true);
    this.outcome.set(null);
    const { settings, secrets } = this.split();
    this.outcome.set(await this.svc.testWithConfig(this.def().id, settings, secrets));
    this.testing.set(false);
  }

  protected async connect(): Promise<void> {
    this.form().markAllAsTouched();
    if (this.form().invalid) return;
    this.connecting.set(true);
    this.outcome.set(null);
    const { settings, secrets } = this.split();
    const r = await this.svc.connect(this.def().id, settings, secrets);
    this.connecting.set(false);
    if (r.ok) {
      this.form().reset();
      this.open.set(false);
    } else this.outcome.set(r);
  }
}
