import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/pipes';

/** Searchable combobox of postable accounts. `value` is the account code ('' = none). */
@Component({
  selector: 'app-account-picker',
  imports: [TranslatePipe],
  template: `
    <div class="relative">
      <input
        class="input"
        [class.invalid]="invalid()"
        type="text"
        role="combobox"
        autocomplete="off"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="label() || ('accounting.account' | t)"
        [placeholder]="'accounting.searchAccount' | t"
        [value]="open() ? query() : display()"
        (focus)="start()"
        (input)="query.set(val($event)); open.set(true)"
        (blur)="close()"
        (keydown.enter)="pickFirst($event)"
        (keydown.escape)="open.set(false)"
      />
      @if (open()) {
        <ul
          class="absolute z-40 mt-1 w-full min-w-72 max-h-64 overflow-y-auto card shadow-pop py-1 text-[13px]"
          role="listbox"
        >
          @for (a of matches(); track a.code) {
            <li
              role="option"
              class="px-3 py-1.5 cursor-pointer hover:bg-surface-3 flex gap-2"
              [class.bg-accent-soft]="a.code === value()"
              (mousedown)="$event.preventDefault(); pick(a.code)"
            >
              <span class="tabular font-semibold w-12 shrink-0">{{ a.code }}</span>
              <span class="truncate">{{ name(a) }}</span>
            </li>
          } @empty {
            <li class="px-3 py-2 text-muted">{{ 'common.noResults' | t }}</li>
          }
        </ul>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPickerComponent {
  private readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);
  readonly value = model('');
  readonly invalid = input(false);
  readonly label = input('');
  /** Allow non-postable (group) accounts, e.g. when choosing a parent. */
  readonly includeGroups = input(false);
  protected readonly open = signal(false);
  protected readonly query = signal('');

  private readonly pool = computed(() =>
    this.data.accounts().filter((a) => a.active && (this.includeGroups() || a.postable)),
  );
  protected readonly matches = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.pool();
    return (
      q
        ? list.filter(
            (a) =>
              a.code.startsWith(q) ||
              a.name.bs.toLowerCase().includes(q) ||
              a.name.en.toLowerCase().includes(q),
          )
        : list
    ).slice(0, 40);
  });
  protected readonly display = computed(() => {
    const a = this.data.accounts().find((x) => x.code === this.value());
    return a ? `${a.code} – ${this.i18n.text(a.name)}` : '';
  });

  protected name(a: { name: { bs: string; en: string } }): string {
    return this.i18n.text(a.name);
  }
  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
  protected start(): void {
    this.query.set('');
    this.open.set(true);
  }
  protected close(): void {
    this.open.set(false);
  }
  protected pick(code: string): void {
    this.value.set(code);
    this.open.set(false);
  }
  protected pickFirst(e: Event): void {
    e.preventDefault();
    const first = this.matches()[0];
    if (first) this.pick(first.code);
  }
}
