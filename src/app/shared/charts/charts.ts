import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';

// Lightweight SVG charts (no chart dependency). Colors: validated categorical slots --series-1..8 in fixed order.
// Every chart has a hover tooltip, a legend for >= 2 series, and an sr-only data table.

export interface Series {
  name: string;
  values: number[];
  /** 1-based categorical slot; defaults to the series index + 1 (fixed order, never cycled). */
  slot?: number;
}
export type Fmt = (v: number) => string;
const defaultFmt: Fmt = (v) => String(Math.round(v));
const color = (s: Series, i: number) => `var(--series-${s.slot ?? i + 1})`;

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  const n = v / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

/** Tracks the host's width so SVG text is never stretched. */
function useWidth(): ReturnType<typeof signal<number>> {
  const el = inject(ElementRef<HTMLElement>);
  const width = signal(600);
  const ro = new ResizeObserver((entries) =>
    width.set(Math.max(200, Math.floor(entries[0].contentRect.width))),
  );
  ro.observe(el.nativeElement);
  inject(DestroyRef).onDestroy(() => ro.disconnect());
  return width;
}

@Component({
  selector: 'app-chart-legend',
  template: `
    @if (items().length > 1) {
      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted mb-2">
        @for (s of items(); track s.name; let i = $index) {
          <li class="inline-flex items-center gap-1.5">
            <span
              class="size-2.5 rounded-sm"
              [style.background]="'var(--series-' + (s.slot ?? i + 1) + ')'"
            ></span
            >{{ s.name }}
          </li>
        }
      </ul>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChartLegendComponent {
  readonly items = input.required<{ name: string; slot?: number }[]>();
}

const PAD = { top: 10, right: 12, bottom: 26, left: 56 };

/** Line / area chart with crosshair tooltip. */
@Component({
  selector: 'app-line-chart',
  imports: [ChartLegendComponent],
  host: { class: 'block relative' },
  template: `
    <app-chart-legend [items]="series()" />
    <svg
      [attr.width]="w()"
      [attr.height]="height()"
      class="block overflow-visible"
      (mousemove)="move($event)"
      (mouseleave)="hover.set(null)"
      role="img"
      [attr.aria-label]="ariaLabel()"
    >
      @for (t of ticks(); track t) {
        <line
          [attr.x1]="pad().left"
          [attr.x2]="w() - pad().right"
          [attr.y1]="y(t)"
          [attr.y2]="y(t)"
          stroke="var(--grid)"
        />
        <text
          [attr.x]="pad().left - 8"
          [attr.y]="y(t) + 4"
          text-anchor="end"
          class="fill-[var(--subtle)] text-[10.5px] tabular"
        >
          {{ fmtAxis()(t) }}
        </text>
      }
      @for (l of labels(); track $index; let i = $index) {
        @if (showLabel(i)) {
          <text
            [attr.x]="x(i)"
            [attr.y]="height() - 6"
            text-anchor="middle"
            class="fill-[var(--subtle)] text-[10.5px]"
          >
            {{ l }}
          </text>
        }
      }
      @for (s of series(); track s.name; let si = $index) {
        @if (area()) {
          <path [attr.d]="areaPath(s.values)" [attr.fill]="col(s, si)" fill-opacity="0.10" />
        }
        <path
          [attr.d]="linePath(s.values)"
          fill="none"
          [attr.stroke]="col(s, si)"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
      }
      @if (hover() !== null) {
        <line
          [attr.x1]="x(hover()!)"
          [attr.x2]="x(hover()!)"
          [attr.y1]="pad().top"
          [attr.y2]="height() - pad().bottom"
          stroke="var(--border-strong)"
          stroke-dasharray="3 3"
        />
        @for (s of series(); track s.name; let si = $index) {
          <circle
            [attr.cx]="x(hover()!)"
            [attr.cy]="y(s.values[hover()!] ?? 0)"
            r="4.5"
            [attr.fill]="col(s, si)"
            stroke="var(--surface)"
            stroke-width="2"
          />
        }
      }
    </svg>
    @if (hover() !== null) {
      <div
        class="absolute z-10 pointer-events-none card px-3 py-2 text-xs shadow-pop min-w-36"
        [style.left.px]="tipX()"
        [style.top.px]="8"
      >
        <div class="font-semibold mb-1">{{ labels()[hover()!] }}</div>
        @for (s of series(); track s.name; let si = $index) {
          <div class="flex items-center justify-between gap-4">
            <span class="inline-flex items-center gap-1.5 text-muted"
              ><span class="size-2 rounded-full" [style.background]="col(s, si)"></span
              >{{ s.name }}</span
            >
            <span class="tabular font-medium">{{ fmt()(s.values[hover()!] ?? 0) }}</span>
          </div>
        }
      </div>
    }
    <table class="sr-only">
      <tr>
        <th></th>
        @for (s of series(); track s.name) {
          <th>{{ s.name }}</th>
        }
      </tr>
      @for (l of labels(); track $index; let i = $index) {
        <tr>
          <td>{{ l }}</td>
          @for (s of series(); track s.name) {
            <td>{{ fmt()(s.values[i] ?? 0) }}</td>
          }
        </tr>
      }
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LineChartComponent {
  readonly labels = input.required<string[]>();
  readonly series = input.required<Series[]>();
  readonly height = input(240);
  readonly area = input(true);
  readonly fmt = input<Fmt>(defaultFmt);
  readonly fmtAxis = input<Fmt>(defaultFmt);
  readonly ariaLabel = input('');
  // Left margin grows with the widest y-axis label (≈6.5 px per char at 11 px), so long amounts never clip.
  protected readonly pad = computed(() => ({
    ...PAD,
    left: Math.max(PAD.left, Math.ceil(Math.max(...this.ticks().map((t) => this.fmtAxis()(t).length)) * 6.5) + 14),
  }));
  protected readonly w = useWidth();
  protected readonly hover = signal<number | null>(null);
  protected readonly max = computed(() =>
    niceMax(Math.max(0, ...this.series().flatMap((s) => s.values))),
  );
  protected readonly ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => f * this.max()));
  protected readonly col = color;

  x(i: number): number {
    const n = Math.max(1, this.labels().length - 1);
    return this.pad().left + (i / n) * (this.w() - this.pad().left - this.pad().right);
  }
  y(v: number): number {
    return this.pad().top + (1 - v / this.max()) * (this.height() - this.pad().top - this.pad().bottom);
  }
  showLabel(i: number): boolean {
    const n = this.labels().length;
    const every = Math.ceil(n / Math.max(2, Math.floor(this.w() / 70)));
    return i % every === 0 || i === n - 1;
  }
  linePath(values: number[]): string {
    return values
      .map((v, i) => `${i ? 'L' : 'M'}${this.x(i).toFixed(1)},${this.y(v).toFixed(1)}`)
      .join('');
  }
  areaPath(values: number[]): string {
    if (!values.length) return '';
    const base = this.y(0);
    return `${this.linePath(values)}L${this.x(values.length - 1)},${base}L${this.x(0)},${base}Z`;
  }
  move(e: MouseEvent): void {
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    const n = this.labels().length;
    if (!n) return;
    const i = Math.round(((px - this.pad().left) / (this.w() - this.pad().left - this.pad().right)) * (n - 1));
    this.hover.set(Math.min(n - 1, Math.max(0, i)));
  }
  protected readonly tipX = computed(() => {
    const h = this.hover();
    if (h === null) return 0;
    const x = this.x(h);
    return x > this.w() - 180 ? x - 170 : x + 12;
  });
}

/** Vertical bar chart: grouped (default) or stacked. */
@Component({
  selector: 'app-bar-chart',
  imports: [ChartLegendComponent],
  host: { class: 'block relative' },
  template: `
    <app-chart-legend [items]="series()" />
    <svg
      [attr.width]="w()"
      [attr.height]="height()"
      class="block overflow-visible"
      (mouseleave)="hover.set(null)"
      role="img"
      [attr.aria-label]="ariaLabel()"
    >
      @for (t of ticks(); track t) {
        <line
          [attr.x1]="pad().left"
          [attr.x2]="w() - pad().right"
          [attr.y1]="y(t)"
          [attr.y2]="y(t)"
          stroke="var(--grid)"
        />
        <text
          [attr.x]="pad().left - 8"
          [attr.y]="y(t) + 4"
          text-anchor="end"
          class="fill-[var(--subtle)] text-[10.5px] tabular"
        >
          {{ fmtAxis()(t) }}
        </text>
      }
      @for (l of labels(); track $index; let i = $index) {
        <rect
          [attr.x]="groupX(i)"
          [attr.y]="pad().top"
          [attr.width]="groupW()"
          [attr.height]="height() - pad().top - pad().bottom"
          fill="transparent"
          (mouseenter)="hover.set(i)"
        />
        @if (hover() === i) {
          <rect
            [attr.x]="groupX(i)"
            [attr.y]="pad().top"
            [attr.width]="groupW()"
            [attr.height]="height() - pad().top - pad().bottom"
            fill="var(--surface-3)"
            opacity="0.6"
            class="pointer-events-none"
          />
        }
        @for (b of bars(i); track b.key) {
          <path [attr.d]="b.d" [attr.fill]="b.fill" class="pointer-events-none" />
        }
        <text
          [attr.x]="groupX(i) + groupW() / 2"
          [attr.y]="height() - 6"
          text-anchor="middle"
          class="fill-[var(--subtle)] text-[10.5px]"
        >
          {{ l }}
        </text>
      }
    </svg>
    @if (hover() !== null) {
      <div
        class="absolute z-10 pointer-events-none card px-3 py-2 text-xs shadow-pop min-w-36"
        [style.left.px]="tipX()"
        [style.top.px]="8"
      >
        <div class="font-semibold mb-1">{{ labels()[hover()!] }}</div>
        @for (s of series(); track s.name; let si = $index) {
          <div class="flex items-center justify-between gap-4">
            <span class="inline-flex items-center gap-1.5 text-muted"
              ><span class="size-2 rounded-full" [style.background]="col(s, si)"></span
              >{{ s.name }}</span
            >
            <span class="tabular font-medium">{{ fmt()(s.values[hover()!] ?? 0) }}</span>
          </div>
        }
      </div>
    }
    <table class="sr-only">
      <tr>
        <th></th>
        @for (s of series(); track s.name) {
          <th>{{ s.name }}</th>
        }
      </tr>
      @for (l of labels(); track $index; let i = $index) {
        <tr>
          <td>{{ l }}</td>
          @for (s of series(); track s.name) {
            <td>{{ fmt()(s.values[i] ?? 0) }}</td>
          }
        </tr>
      }
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarChartComponent {
  readonly labels = input.required<string[]>();
  readonly series = input.required<Series[]>();
  readonly stacked = input(false);
  readonly height = input(240);
  readonly fmt = input<Fmt>(defaultFmt);
  readonly fmtAxis = input<Fmt>(defaultFmt);
  readonly ariaLabel = input('');
  // Left margin grows with the widest y-axis label (≈6.5 px per char at 11 px), so long amounts never clip.
  protected readonly pad = computed(() => ({
    ...PAD,
    left: Math.max(PAD.left, Math.ceil(Math.max(...this.ticks().map((t) => this.fmtAxis()(t).length)) * 6.5) + 14),
  }));
  protected readonly w = useWidth();
  protected readonly hover = signal<number | null>(null);
  protected readonly col = color;
  protected readonly max = computed(() => {
    const s = this.series();
    const vals = this.stacked()
      ? this.labels().map((_, i) => s.reduce((a, x) => a + Math.max(0, x.values[i] ?? 0), 0))
      : s.flatMap((x) => x.values);
    return niceMax(Math.max(0, ...vals));
  });
  protected readonly ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => f * this.max()));
  protected readonly groupW = computed(
    () => (this.w() - this.pad().left - this.pad().right) / Math.max(1, this.labels().length),
  );

  groupX(i: number): number {
    return this.pad().left + i * this.groupW();
  }
  y(v: number): number {
    return this.pad().top + (1 - v / this.max()) * (this.height() - this.pad().top - this.pad().bottom);
  }
  /** Bars with 4px rounded data-end anchored to the baseline, 2px gap between neighbours. */
  bars(i: number): { key: string; d: string; fill: string }[] {
    const s = this.series();
    const inner = Math.min(
      this.groupW() * 0.64,
      this.stacked() ? 36 : 22 * s.length + 2 * (s.length - 1),
    );
    const x0 = this.groupX(i) + (this.groupW() - inner) / 2;
    const base = this.y(0);
    const out: { key: string; d: string; fill: string }[] = [];
    if (this.stacked()) {
      let acc = 0;
      s.forEach((ser, si) => {
        const v = Math.max(0, ser.values[i] ?? 0);
        if (!v) return;
        const top = this.y(acc + v);
        const bottom = this.y(acc) - (acc ? 2 : 0);
        const isTop = si === s.length - 1 || s.slice(si + 1).every((x) => !(x.values[i] ?? 0));
        out.push({
          key: ser.name,
          d: rectPath(x0, top, inner, Math.max(0, bottom - top), isTop ? 4 : 0),
          fill: color(ser, si),
        });
        acc += v;
      });
    } else {
      const bw = (inner - 2 * (s.length - 1)) / s.length;
      s.forEach((ser, si) => {
        const v = Math.max(0, ser.values[i] ?? 0);
        const top = this.y(v);
        out.push({
          key: ser.name,
          d: rectPath(x0 + si * (bw + 2), top, bw, base - top, 4),
          fill: color(ser, si),
        });
      });
    }
    return out;
  }
  protected readonly tipX = computed(() => {
    const h = this.hover();
    if (h === null) return 0;
    const x = this.groupX(h) + this.groupW();
    return x > this.w() - 180 ? this.groupX(h) - 170 : x + 4;
  });
}

function rectPath(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0 || w <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

export interface DonutItem {
  label: string;
  value: number;
  slot?: number;
}

/** Donut with legend list; folds beyond 8 into the caller's "Other". */
@Component({
  selector: 'app-donut-chart',
  host: { class: 'block' },
  template: `
    <div class="flex items-center gap-5">
      <svg
        [attr.width]="size()"
        [attr.height]="size()"
        viewBox="0 0 100 100"
        class="shrink-0 -rotate-90"
        role="img"
        [attr.aria-label]="ariaLabel()"
      >
        @for (a of arcs(); track a.label; let i = $index) {
          <circle
            cx="50"
            cy="50"
            r="38"
            fill="none"
            [attr.stroke]="a.color"
            stroke-width="14"
            [attr.stroke-dasharray]="a.dash"
            [attr.stroke-dashoffset]="a.offset"
            (mouseenter)="hover.set(i)"
            (mouseleave)="hover.set(null)"
            [attr.opacity]="hover() === null || hover() === i ? 1 : 0.35"
            class="transition-opacity cursor-default"
          />
        }
      </svg>
      <ul class="flex-1 min-w-0 space-y-1.5 text-xs">
        @for (a of arcs(); track a.label; let i = $index) {
          <li
            class="flex items-center justify-between gap-3 rounded px-1 -mx-1"
            [class.bg-surface-3]="hover() === i"
            (mouseenter)="hover.set(i)"
            (mouseleave)="hover.set(null)"
          >
            <span class="inline-flex items-center gap-2 min-w-0"
              ><span class="size-2.5 rounded-sm shrink-0" [style.background]="a.color"></span
              ><span class="truncate text-muted">{{ a.label }}</span></span
            >
            <span class="tabular font-medium"
              >{{ fmt()(a.value) }}
              <span class="text-subtle font-normal">· {{ a.pct }}%</span></span
            >
          </li>
        }
      </ul>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DonutChartComponent {
  private readonly i18n = inject(I18nService);
  readonly items = input.required<DonutItem[]>();
  readonly size = input(132);
  readonly fmt = input<Fmt>(defaultFmt);
  readonly ariaLabel = input('');
  protected readonly hover = signal<number | null>(null);
  protected readonly arcs = computed(() => {
    const positive = this.items().filter((i) => i.value > 0);
    // Max 8 categorical slots (never cycled): the rest folds into "Other" in the neutral grey.
    const items: DonutItem[] =
      positive.length <= 8
        ? positive
        : [...positive.slice(0, 7), { label: this.i18n.t('common.other'), value: positive.slice(7).reduce((a, b) => a + b.value, 0), slot: 0 }];
    const total = items.reduce((a, b) => a + b.value, 0) || 1;
    const C = 2 * Math.PI * 38;
    const gap = items.length > 1 ? 1.2 : 0; // surface gap between segments
    let acc = 0;
    return items.map((it, i) => {
      const len = (it.value / total) * C;
      const arc = {
        label: it.label,
        value: it.value,
        pct: Math.round((it.value / total) * 100),
        color: it.slot === 0 ? 'var(--subtle)' : `var(--series-${it.slot ?? i + 1})`,
        dash: `${Math.max(0, len - gap)} ${C}`,
        offset: -acc,
      };
      acc += len;
      return arc;
    });
  });
}

/** Ranked horizontal bars (HTML) — e.g. most profitable clients. */
@Component({
  selector: 'app-rank-bars',
  host: { class: 'block' },
  template: `
    <ul class="space-y-2.5">
      @for (it of rows(); track it.label) {
        <li class="text-xs">
          <div class="flex items-center justify-between gap-3 mb-1">
            <span class="truncate text-fg">{{ it.label }}</span>
            <span class="tabular font-medium text-fg">{{ fmt()(it.value) }}</span>
          </div>
          <div class="h-2 rounded-full bg-surface-3 overflow-hidden" [attr.title]="fmt()(it.value)">
            <div
              class="h-full rounded-full"
              [style.width.%]="it.pct"
              [style.background]="'var(--series-' + slot() + ')'"
            ></div>
          </div>
        </li>
      }
    </ul>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankBarsComponent {
  readonly items = input.required<{ label: string; value: number }[]>();
  readonly fmt = input<Fmt>(defaultFmt);
  readonly slot = input(1);
  protected readonly rows = computed(() => {
    const max = Math.max(1, ...this.items().map((i) => i.value));
    return this.items().map((i) => ({ ...i, pct: Math.max(2, (i.value / max) * 100) }));
  });
}

export const CHARTS = [
  LineChartComponent,
  BarChartComponent,
  DonutChartComponent,
  RankBarsComponent,
] as const;
