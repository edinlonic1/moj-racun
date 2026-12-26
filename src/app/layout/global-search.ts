import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { SessionService } from '../core/auth/session.service';
import { ScopedData } from '../core/data/scoped-data';
import { I18nService } from '../core/i18n/i18n.service';
import { TranslatePipe } from '../core/i18n/pipes';
import { LayoutService } from '../core/ui/ui.services';
import { IconComponent } from '../shared/ui/icon';
import { NAV } from './nav';

interface Hit {
  group: string; // i18n key
  icon: string;
  label: string;
  meta: string;
  url: string;
}

/** Ctrl+K command palette searching pages and tenant-scoped records. */
@Component({
  selector: 'app-global-search',
  imports: [IconComponent, TranslatePipe],
  template: `
    @if (layout.searchOpen()) {
      <div
        class="fixed inset-0 z-[65] flex items-start justify-center p-4 pt-[10vh] bg-slate-950/50 backdrop-blur-[2px]"
        (click)="close()"
      >
        <div
          class="card w-full max-w-2xl shadow-pop overflow-hidden animate-in"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="'shell.search' | t"
          (click)="$event.stopPropagation()"
        >
          <div class="flex items-center gap-3 px-4 border-b border-line">
            <app-icon name="search" [size]="18" class="text-subtle" />
            <input
              #box
              class="flex-1 h-14 bg-transparent outline-none text-[15px] placeholder:text-subtle"
              [placeholder]="'shell.searchPlaceholder' | t"
              [value]="q()"
              (input)="q.set($any($event.target).value); active.set(0)"
              (keydown)="key($event)"
            />
            <span class="kbd">Esc</span>
          </div>
          <div class="max-h-[60vh] overflow-y-auto py-2">
            @for (h of hits(); track h.url + h.label; let i = $index) {
              @if (i === 0 || hits()[i - 1].group !== h.group) {
                <div
                  class="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-subtle"
                >
                  {{ h.group | t }}
                </div>
              }
              <button
                type="button"
                class="w-full flex items-center gap-3 px-4 py-2 text-left cursor-pointer"
                [class.bg-surface-3]="i === active()"
                (mouseenter)="active.set(i)"
                (click)="go(h)"
              >
                <app-icon [name]="h.icon" [size]="16" class="text-subtle" />
                <span class="flex-1 min-w-0 truncate text-[13px]">{{ h.label }}</span>
                <span class="text-xs text-subtle truncate max-w-[40%]">{{ h.meta }}</span>
              </button>
            } @empty {
              <div class="px-4 py-10 text-center text-[13px] text-muted">
                {{ 'shell.noResults' | t }}
              </div>
            }
          </div>
          <div
            class="flex items-center gap-4 px-4 py-2 border-t border-line bg-surface-2 text-[11px] text-subtle"
          >
            <span><span class="kbd">↑↓</span> {{ 'shell.navigate' | t }}</span>
            <span><span class="kbd">Enter</span> {{ 'shell.open' | t }}</span>
            <span><span class="kbd">Alt L</span> {{ 'shell.language' | t }}</span>
            <span><span class="kbd">Alt T</span> {{ 'shell.toggleTheme' | t }}</span>
          </div>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlobalSearchComponent {
  protected readonly layout = inject(LayoutService);
  private readonly data = inject(ScopedData);
  private readonly session = inject(SessionService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  protected readonly q = signal('');
  protected readonly active = signal(0);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  constructor() {
    effect(() => this.box()?.nativeElement.focus());
  }

  protected readonly hits = computed<Hit[]>(() => {
    const q = this.q().trim().toLowerCase();
    const t = (k: string) => this.i18n.t(k);
    const pages: Hit[] = NAV.filter((n) => this.session.can(n.section)).flatMap((n) =>
      n.children
        ? n.children.map((c) => ({
            group: 'shell.pages',
            icon: n.icon,
            label: t(`nav.${c.key}`),
            meta: t(`nav.${n.key}`),
            url: c.route,
          }))
        : [
            {
              group: 'shell.pages',
              icon: n.icon,
              label: t(`nav.${n.key}`),
              meta: '',
              url: n.route!,
            },
          ],
    );
    if (!q) return pages.slice(0, 8);
    const m = (s: string) => s.toLowerCase().includes(q);
    const out: Hit[] = pages.filter((p) => m(p.label));
    if (this.session.can('clients')) {
      out.push(
        ...this.data
          .clients()
          .filter((c) => m(c.name) || c.jib.includes(q) || m(c.city))
          .slice(0, 6)
          .map((c) => ({
            group: 'nav.clients',
            icon: 'building-2',
            label: c.name,
            meta: `JIB ${c.jib} · ${c.city}`,
            url: `/clients/${c.id}`,
          })),
      );
    }
    if (this.session.can('invoicing')) {
      out.push(
        ...this.data
          .invoices()
          .filter((i) => m(i.number) || m(this.data.partnerName(i.partnerId)))
          .slice(0, 6)
          .map((i) => ({
            group: 'nav.invoicing',
            icon: 'receipt',
            label: i.number,
            meta: `${this.data.partnerName(i.partnerId)} · ${this.data.client(i.clientId)?.name ?? ''}`,
            url:
              i.kind === 'sales'
                ? `/invoicing/sales?open=${i.id}`
                : `/invoicing/purchases?open=${i.id}`,
          })),
      );
    }
    if (this.session.can('documents')) {
      out.push(
        ...this.data
          .documents()
          .filter((d) => m(d.name))
          .slice(0, 5)
          .map((d) => ({
            group: 'nav.documents',
            icon: 'file-text',
            label: d.name,
            meta: this.data.client(d.clientId)?.name ?? '',
            url: `/documents?open=${d.id}`,
          })),
      );
    }
    if (this.session.can('tasks')) {
      out.push(
        ...this.data
          .tasks()
          .filter((x) => m(x.title))
          .slice(0, 5)
          .map((x) => ({
            group: 'nav.tasks',
            icon: 'list-checks',
            label: x.title,
            meta: this.data.client(x.clientId)?.name ?? '',
            url: `/tasks?open=${x.id}`,
          })),
      );
    }
    if (this.session.can('grants')) {
      out.push(
        ...this.data
          .grants()
          .filter((g) => m(g.title.bs) || m(g.title.en) || m(g.institution))
          .slice(0, 5)
          .map((g) => ({
            group: 'nav.grants',
            icon: 'gift',
            label: this.i18n.text(g.title),
            meta: g.institution,
            url: `/grants/${g.id}`,
          })),
      );
    }
    return out;
  });

  key(e: KeyboardEvent): void {
    const n = this.hits().length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.active.update((a) => (a + 1) % Math.max(1, n));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.active.update((a) => (a - 1 + n) % Math.max(1, n));
    } else if (e.key === 'Enter') {
      const h = this.hits()[this.active()];
      if (h) this.go(h);
    } else if (e.key === 'Escape') {
      this.close();
    }
  }

  go(h: Hit): void {
    this.close();
    this.router.navigateByUrl(h.url);
  }

  close(): void {
    this.layout.searchOpen.set(false);
    this.q.set('');
  }
}
