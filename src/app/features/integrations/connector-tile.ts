import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { monogram } from './catalog';

/** Brand-neutral monogram tile (no real logos). */
@Component({
  selector: 'app-connector-tile',
  template: `<span class="inline-flex items-center justify-center rounded-xl text-white font-semibold shrink-0 select-none"
    [style.background]="color()" [style.width.px]="size()" [style.height.px]="size()" [style.fontSize.px]="size() * 0.38" aria-hidden="true">{{ letters() }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectorTileComponent {
  readonly name = input.required<string>();
  readonly color = input.required<string>();
  readonly size = input(40);
  protected readonly letters = computed(() => monogram(this.name()));
}
