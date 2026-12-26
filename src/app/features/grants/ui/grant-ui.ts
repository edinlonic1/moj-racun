import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/pipes';

/** Circular match score. Color + number, never color alone. */
@Component({
  selector: 'app-match-ring',
  template: `
    <div class="relative inline-flex items-center justify-center" [style.width.px]="size()" [style.height.px]="size()"
      role="img" [attr.aria-label]="score() + '%'">
      <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 40 40" class="-rotate-90">
        <circle cx="20" cy="20" r="16" fill="none" stroke="var(--surface-3)" stroke-width="4" />
        <circle cx="20" cy="20" r="16" fill="none" [attr.stroke]="color()" stroke-width="4" stroke-linecap="round"
          [attr.stroke-dasharray]="dash()" />
      </svg>
      <span class="absolute text-[11px] font-semibold tabular text-fg">{{ score() }}%</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchRingComponent {
  readonly score = input.required<number>();
  readonly size = input(44);
  protected readonly dash = computed(() => `${(this.score() / 100) * 100.53} 100.53`);
  protected readonly color = computed(() =>
    this.score() >= 80 ? 'var(--success)' : this.score() >= 50 ? 'var(--warning)' : 'var(--subtle)',
  );
}

/** "12 days left" / "closed 3 days ago" / "opens in 5 days". */
@Component({
  selector: 'app-countdown',
  imports: [TranslatePipe],
  template: `<span [class]="cls()">{{ key() | t: { n: abs() } }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CountdownComponent {
  readonly days = input.required<number>();
  readonly status = input.required<string>();
  protected readonly abs = computed(() => Math.abs(this.days()));
  protected readonly key = computed(() =>
    this.status() === 'upcoming'
      ? 'grants.countdown.upcoming'
      : this.days() < 0
        ? 'grants.countdown.closed'
        : this.days() === 0
          ? 'grants.countdown.today'
          : 'grants.countdown.left',
  );
  protected readonly cls = computed(() =>
    this.status() === 'closing_soon' ? 'text-warning font-medium' : 'text-muted',
  );
}

/** Heat-cell shade: single hue (accent) with opacity by score. */
export function heat(score: number, eligible: boolean): string {
  if (!eligible && score < 50) return 'transparent';
  const a = Math.max(0.08, (score / 100) * (eligible ? 0.95 : 0.45));
  return `color-mix(in srgb, var(--accent) ${Math.round(a * 100)}%, transparent)`;
}
