import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/pipes';
import { IconComponent } from './icon';

/** Page title row with optional subtitle and projected actions. */
@Component({
  selector: 'app-page-header',
  
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div class="min-w-0">
        <h1 class="text-[22px] font-semibold tracking-tight text-fg flex items-center gap-2">
          {{ title() }}
          @if (demo()) {
            <span class="badge badge-demo">DEMO</span>
          }
        </h1>
        @if (subtitle()) {
          <p class="mt-1 text-[13px] text-muted">{{ subtitle() }}</p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2"><ng-content /></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly demo = input(false);
}

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

/** KPI tile: label, headline value, optional delta and link. */
@Component({
  selector: 'app-kpi',
  imports: [IconComponent, RouterLink],
  template: `
    <a
      [routerLink]="link()"
      class="card block p-4 h-full hover:border-line-strong transition-colors group"
      [class.pointer-events-none]="!link()"
    >
      <div class="flex items-start justify-between gap-2">
        <div class="text-xs font-medium text-muted">{{ label() }}</div>
        @if (icon()) {
          <span
            class="inline-flex size-8 items-center justify-center rounded-lg"
            [class]="toneBg()"
          >
            <app-icon [name]="icon()" [size]="16" />
          </span>
        }
      </div>
      <div class="mt-2 text-[24px] font-semibold tracking-tight tabular text-fg">{{ value() }}</div>
      @if (hint() || delta() !== null) {
        <div class="mt-1 flex items-center gap-1.5 text-xs">
          @if (delta() !== null) {
            <span
              class="inline-flex items-center gap-0.5 font-semibold"
              [class.text-success]="(delta() ?? 0) >= 0"
              [class.text-danger]="(delta() ?? 0) < 0"
            >
              <app-icon
                [name]="(delta() ?? 0) >= 0 ? 'trending-up' : 'trending-down'"
                [size]="13"
              />
              {{ (delta() ?? 0) >= 0 ? '+' : '' }}{{ delta() }}%
            </span>
          }
          <span class="text-subtle truncate">{{ hint() }}</span>
        </div>
      }
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly icon = input<string>('');
  readonly tone = input<Tone>('accent');
  readonly delta = input<number | null>(null);
  readonly hint = input<string>('');
  readonly link = input<string | null>(null);
  protected readonly toneBg = computed(
    () =>
      `bg-${this.tone() === 'neutral' ? 'surface-3' : this.tone() + '-soft'} text-${this.tone() === 'neutral' ? 'muted' : this.tone()}`,
  );
}

/** Centered empty / error state. */
@Component({
  selector: 'app-empty',
  imports: [IconComponent],
  template: `
    <div class="flex flex-col items-center justify-center text-center py-12 px-6">
      <span
        class="inline-flex size-11 items-center justify-center rounded-xl bg-surface-3 text-subtle mb-3"
        [class.text-danger]="error()"
      >
        <app-icon [name]="icon()" [size]="20" />
      </span>
      <div class="text-sm font-semibold text-fg">{{ title() }}</div>
      @if (message()) {
        <p class="mt-1 text-[13px] text-muted max-w-sm">{{ message() }}</p>
      }
      <div class="mt-4 flex gap-2"><ng-content /></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyStateComponent {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly message = input<string>('');
  readonly error = input(false);
}

/** Initials avatar with a stable color. */
@Component({
  selector: 'app-avatar',
  template: `<span
    class="inline-flex items-center justify-center rounded-full font-semibold text-white shrink-0"
    [style.background]="color() || fallback()"
    [style.width.px]="size()"
    [style.height.px]="size()"
    [style.fontSize.px]="size() * 0.38"
    [attr.title]="name()"
    >{{ initials() }}</span
  >`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarComponent {
  readonly name = input.required<string>();
  readonly color = input<string>('');
  readonly size = input(28);
  protected readonly initials = computed(() =>
    this.name()
      .replace(/^dr\.\s*/i, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase(),
  );
  protected readonly fallback = computed(() => {
    const palette = [
      '#1d4ed8',
      '#0891b2',
      '#7c3aed',
      '#059669',
      '#db2777',
      '#ea580c',
      '#4f46e5',
      '#0f766e',
    ];
    let h = 0;
    for (const ch of this.name()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return palette[h % palette.length];
  });
}

/** Modal dialog. Closes on Escape and backdrop click. Use [(open)]. */
@Component({
  selector: 'app-modal',
  imports: [IconComponent, TranslatePipe],
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-50 flex items-start justify-center p-4 sm:pt-[8vh] bg-slate-950/50 backdrop-blur-[2px] animate-in"
        (click)="close()"
      >
        <div
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="title()"
          class="card w-full max-h-[86vh] flex flex-col shadow-pop"
          [class]="widthClass()"
          (click)="$event.stopPropagation()"
        >
          <div class="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
            <div>
              <h2 class="text-[15px] font-semibold">{{ title() }}</h2>
              @if (subtitle()) {
                <p class="text-xs text-muted mt-0.5">{{ subtitle() }}</p>
              }
            </div>
            <button
              type="button"
              class="btn-icon"
              (click)="close()"
              [attr.aria-label]="'common.close' | t"
            >
              <app-icon name="x" />
            </button>
          </div>
          <div class="px-5 py-4 overflow-y-auto"><ng-content /></div>
          <div
            class="flex justify-end gap-2 px-5 py-3 border-t border-line bg-surface-2 rounded-b-xl empty:hidden"
          >
            <ng-content select="[footer]" />
          </div>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalComponent {
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly size = input<'sm' | 'md' | 'lg' | 'xl'>('md');
  readonly closed = output<void>();
  protected readonly widthClass = computed(
    () => ({ sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' })[this.size()],
  );

  @HostListener('document:keydown.escape')
  close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.closed.emit();
  }
}

/** Right-side drawer. Use [(open)]. */
@Component({
  selector: 'app-drawer',
  imports: [IconComponent, TranslatePipe],
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-50 bg-slate-950/40" (click)="close()">
        <aside
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="title()"
          class="absolute right-0 top-0 h-full w-full bg-surface border-l border-line shadow-pop flex flex-col animate-in"
          [style.maxWidth.px]="width()"
          (click)="$event.stopPropagation()"
        >
          <div class="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
            <div class="min-w-0">
              <h2 class="text-[15px] font-semibold truncate">{{ title() }}</h2>
              @if (subtitle()) {
                <p class="text-xs text-muted mt-0.5 truncate">{{ subtitle() }}</p>
              }
            </div>
            <button
              type="button"
              class="btn-icon"
              (click)="close()"
              [attr.aria-label]="'common.close' | t"
            >
              <app-icon name="x" />
            </button>
          </div>
          <div class="flex-1 overflow-y-auto px-5 py-4"><ng-content /></div>
          <div
            class="flex justify-end gap-2 px-5 py-3 border-t border-line bg-surface-2 empty:hidden"
          >
            <ng-content select="[footer]" />
          </div>
        </aside>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DrawerComponent {
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly width = input(560);
  readonly closed = output<void>();

  @HostListener('document:keydown.escape')
  close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.closed.emit();
  }
}

/** Inline notice used to label simulated / demo-only functionality honestly. */
@Component({
  selector: 'app-notice',
  imports: [IconComponent],
  template: `
    <div
      class="flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-[12.5px]"
      [class]="cls()"
    >
      <app-icon [name]="icon()" [size]="15" class="mt-0.5" />
      <div class="min-w-0"><ng-content /></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoticeComponent {
  readonly tone = input<'info' | 'warning' | 'success' | 'danger'>('info');
  protected readonly icon = computed(
    () =>
      ({ info: 'info', warning: 'circle-alert', success: 'check-circle-2', danger: 'x-circle' })[
        this.tone()
      ],
  );
  protected readonly cls = computed(
    () => `bg-${this.tone()}-soft border-${this.tone()}/25 text-${this.tone()}`,
  );
}
