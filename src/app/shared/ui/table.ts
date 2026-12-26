import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslatePipe } from '../../core/i18n/pipes';
import { IconComponent } from './icon';

export type SortDir = 'asc' | 'desc';

/**
 * Client-side table state: text search, sort and pagination over a source signal.
 * Usage: `table = createTable(this.rows, { search: r => r.name, sort: { name: r => r.name }, pageSize: 10 })`.
 */
export function createTable<T>(
  source: Signal<T[]>,
  opts: {
    search?: (row: T) => string;
    sort?: Record<string, (row: T) => string | number>;
    pageSize?: number;
    initialSort?: [string, SortDir];
  },
) {
  const query = signal('');
  const sortKey = signal<string | null>(opts.initialSort?.[0] ?? null);
  const sortDir = signal<SortDir>(opts.initialSort?.[1] ?? 'asc');
  const page = signal(1);
  const pageSize = signal(opts.pageSize ?? 10);

  const filtered = computed(() => {
    const q = query().trim().toLowerCase();
    let rows = source();
    if (q && opts.search) rows = rows.filter((r) => opts.search!(r).toLowerCase().includes(q));
    const key = sortKey();
    const get = key ? opts.sort?.[key] : undefined;
    if (get) {
      const dir = sortDir() === 'asc' ? 1 : -1;
      rows = [...rows].sort((a, b) => {
        const va = get(a);
        const vb = get(b);
        return (
          (typeof va === 'number' && typeof vb === 'number'
            ? va - vb
            : String(va).localeCompare(String(vb), 'bs')) * dir
        );
      });
    }
    return rows;
  });
  const pageCount = computed(() => Math.max(1, Math.ceil(filtered().length / pageSize())));
  const rows = computed(() => {
    const p = Math.min(page(), pageCount());
    return filtered().slice((p - 1) * pageSize(), p * pageSize());
  });

  return {
    query,
    sortKey,
    sortDir,
    page,
    pageSize,
    filtered,
    rows,
    pageCount,
    total: computed(() => filtered().length),
    setQuery(q: string) {
      query.set(q);
      page.set(1);
    },
    toggleSort(key: string) {
      if (sortKey() === key) sortDir.update((d) => (d === 'asc' ? 'desc' : 'asc'));
      else {
        sortKey.set(key);
        sortDir.set('asc');
      }
    },
  };
}
export type TableState<T> = ReturnType<typeof createTable<T>>;

/** Sortable header cell content: <th><app-sort-header key="name" [table]="table">Name</app-sort-header></th> */
@Component({
  selector: 'app-sort-header',
  imports: [IconComponent],
  template: `
    <button
      type="button"
      class="inline-flex items-center gap-1 uppercase tracking-wide hover:text-fg cursor-pointer"
      [class.text-fg]="active()"
      (click)="table().toggleSort(key())"
    >
      <ng-content />
      <app-icon
        [name]="
          active()
            ? table().sortDir() === 'asc'
              ? 'chevron-up'
              : 'chevron-down'
            : 'chevrons-up-down'
        "
        [size]="12"
      />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SortHeaderComponent {
  readonly key = input.required<string>();
  readonly table = input.required<{
    sortKey: Signal<string | null>;
    sortDir: Signal<SortDir>;
    toggleSort: (k: string) => void;
  }>();
  protected readonly active = computed(() => this.table().sortKey() === this.key());
}

@Component({
  selector: 'app-pagination',
  imports: [IconComponent, TranslatePipe],
  template: `
    <div class="flex items-center justify-between gap-3 px-4 py-3 text-xs text-muted">
      <span>{{ 'common.showingOf' | t: { from: from(), to: to(), total: total() } }}</span>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="btn-icon size-8"
          [disabled]="page() <= 1"
          (click)="pageChange.emit(page() - 1)"
          [attr.aria-label]="'common.previous' | t"
        >
          <app-icon name="chevron-left" />
        </button>
        <span class="px-2 tabular">{{ page() }} / {{ pageCount() }}</span>
        <button
          type="button"
          class="btn-icon size-8"
          [disabled]="page() >= pageCount()"
          (click)="pageChange.emit(page() + 1)"
          [attr.aria-label]="'common.next' | t"
        >
          <app-icon name="chevron-right" />
        </button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationComponent {
  readonly page = input.required<number>();
  readonly pageCount = input.required<number>();
  readonly total = input.required<number>();
  readonly pageSize = input(10);
  readonly pageChange = output<number>();
  protected readonly from = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1,
  );
  protected readonly to = computed(() => Math.min(this.total(), this.page() * this.pageSize()));
}

/** Search input bound to a table's query. */
@Component({
  selector: 'app-search-input',
  imports: [IconComponent],
  template: `
    <label class="relative block">
      <app-icon
        name="search"
        [size]="15"
        class="absolute left-3 top-1/2 -translate-y-1/2 text-subtle pointer-events-none"
      />
      <input
        class="input pl-9"
        type="search"
        [placeholder]="placeholder()"
        [value]="value()"
        (input)="valueChange.emit($any($event.target).value)"
        [attr.aria-label]="placeholder()"
      />
    </label>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchInputComponent {
  readonly value = input('');
  readonly placeholder = input('');
  readonly valueChange = output<string>();
}
