import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ScopedData } from '../../core/data/scoped-data';
import { TranslatePipe } from '../../core/i18n/pipes';
import { PERIOD_PRESETS, PeriodPreset, WorkContext } from './work-context';

/** Client selector + period filter bound to the shared WorkContext. */
@Component({
  selector: 'app-work-filter',
  imports: [TranslatePipe],
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <div class="min-w-56">
        <label class="label" for="wf-client">{{ 'common.client' | t }}</label>
        <select id="wf-client" class="select" [value]="clientValue()" (change)="setClient($event)">
          @if (allowAll()) {
            <option value="all">{{ 'common.allClients' | t }}</option>
          }
          @for (c of clients(); track c.id) {
            <option [value]="c.id" [selected]="c.id === clientValue()">{{ c.name }}</option>
          }
        </select>
      </div>
      @if (showPeriod()) {
        <div>
          <label class="label" for="wf-period">{{ 'common.period' | t }}</label>
          <select id="wf-period" class="select" (change)="setPreset($event)">
            @for (p of presets; track p) {
              <option [value]="p" [selected]="p === ctx.preset()">
                {{ 'accounting.period.' + p | t }}
              </option>
            }
          </select>
        </div>
        @if (ctx.preset() === 'custom') {
          <div>
            <label class="label" for="wf-from">{{ 'common.from' | t }}</label>
            <input
              id="wf-from"
              type="date"
              class="input"
              [value]="ctx.customFrom()"
              (change)="ctx.customFrom.set(val($event))"
            />
          </div>
          <div>
            <label class="label" for="wf-to">{{ 'common.to' | t }}</label>
            <input
              id="wf-to"
              type="date"
              class="input"
              [value]="ctx.customTo()"
              (change)="ctx.customTo.set(val($event))"
            />
          </div>
        }
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkFilterComponent {
  protected readonly ctx = inject(WorkContext);
  private readonly data = inject(ScopedData);
  readonly allowAll = input(false);
  readonly showPeriod = input(true);
  protected readonly presets = PERIOD_PRESETS;
  protected readonly clients = this.data.activeClients;
  protected readonly clientValue = computed(() =>
    this.allowAll() ? this.ctx.listClient() : this.ctx.single(),
  );

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected setClient(e: Event): void {
    this.ctx.selected.set(this.val(e));
  }
  protected setPreset(e: Event): void {
    this.ctx.preset.set(this.val(e) as PeriodPreset);
  }
}
