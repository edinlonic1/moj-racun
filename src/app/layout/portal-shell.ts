import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SessionService } from '../core/auth/session.service';
import { DemoStore } from '../core/data/demo-store';
import { ScopedData } from '../core/data/scoped-data';
import { I18nService } from '../core/i18n/i18n.service';
import { AgoPipe, TranslatePipe } from '../core/i18n/pipes';
import { PresentationService, ThemeService } from '../core/ui/ui.services';
import { WorkflowService } from '../core/workflows/workflow.service';
import { PresentationPanelComponent } from '../features/presentation/presentation-panel';
import { DropdownComponent } from '../shared/ui/dropdown';
import { IconComponent } from '../shared/ui/icon';
import { AvatarComponent } from '../shared/ui/primitives';
import { PORTAL_NAV } from './nav';

/** Business-client portal: office-branded, mobile-first, bottom tab bar on phones. */
@Component({
  selector: 'app-portal-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    TranslatePipe,
    AgoPipe,
    DropdownComponent,
    AvatarComponent,
    PresentationPanelComponent,
  ],
  template: `
    <div class="min-h-screen flex flex-col bg-bg">
      <header class="sticky top-0 z-20 bg-surface/95 backdrop-blur border-b border-line">
        <div class="max-w-6xl mx-auto flex items-center gap-3 h-14 px-4">
          <span
            class="inline-flex size-8 items-center justify-center rounded-lg text-white text-sm font-bold shrink-0"
            [style.background]="session.office().brandColor"
            >{{ session.office().name[0] }}</span
          >
          <div class="min-w-0 leading-tight">
            <div class="text-[13px] font-semibold truncate">{{ client()?.name }}</div>
            <div class="text-[11px] text-subtle truncate">
              {{ 'portal.poweredBy' | t: { office: session.office().name } }}
            </div>
          </div>
          <nav class="hidden md:flex items-center gap-1 ml-6">
            @for (n of nav(); track n.key) {
              <a
                [routerLink]="n.route"
                routerLinkActive="!text-accent !bg-accent-soft"
                [routerLinkActiveOptions]="{ exact: n.route === '/portal' }"
                class="h-8 px-3 rounded-md inline-flex items-center text-[12.5px] font-medium text-muted hover:text-fg"
                >{{ 'portalNav.' + n.key | t }}</a
              >
            }
          </nav>
          <div class="flex-1"></div>
          <div class="flex items-center rounded-lg border border-line p-0.5">
            <button
              type="button"
              class="h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer"
              [class]="i18n.isBs() ? 'bg-brand text-white' : 'text-muted'"
              (click)="i18n.setLang('bs-BA')"
            >
              BS
            </button>
            <button
              type="button"
              class="h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer"
              [class]="!i18n.isBs() ? 'bg-brand text-white' : 'text-muted'"
              (click)="i18n.setLang('en-US')"
            >
              EN
            </button>
          </div>
          <button
            type="button"
            class="btn-icon hidden sm:inline-flex"
            (click)="theme.toggle()"
            [attr.aria-label]="'shell.toggleTheme' | t"
          >
            <app-icon [name]="theme.dark() ? 'sun' : 'moon'" [size]="17" />
          </button>
          <app-dropdown [width]="340">
            <button
              trigger
              type="button"
              class="btn-icon relative"
              [attr.aria-label]="'shell.notifications' | t"
            >
              <app-icon name="bell" [size]="17" />
              @if (unread()) {
                <span
                  class="absolute top-1.5 right-1.5 min-w-4 h-4 px-1 rounded-full bg-danger text-white text-[9.5px] font-bold inline-flex items-center justify-center"
                  >{{ unread() }}</span
                >
              }
            </button>
            @for (n of data.notifications().slice(0, 10); track n.id) {
              <button
                type="button"
                data-close
                class="w-full flex gap-3 px-4 py-3 text-left hover:bg-surface-3 border-b border-line last:border-0 cursor-pointer"
                (click)="open(n.id, n.link)"
              >
                <span
                  class="mt-1.5 size-2 rounded-full shrink-0"
                  [class]="n.read ? 'bg-transparent' : 'bg-accent'"
                ></span>
                <span class="flex-1 min-w-0"
                  ><span class="block text-[13px]">{{
                    'notifications.' + n.key | t: n.params
                  }}</span
                  ><span class="block text-[11px] text-subtle mt-0.5">{{ n.at | ago }}</span></span
                >
              </button>
            } @empty {
              <div class="px-4 py-8 text-center text-[13px] text-muted">
                {{ 'shell.noNotifications' | t }}
              </div>
            }
          </app-dropdown>
          <app-dropdown [width]="280">
            <button
              trigger
              type="button"
              class="cursor-pointer"
              [attr.aria-label]="'shell.userMenu' | t"
            >
              <app-avatar [name]="session.user().name" [size]="30" />
            </button>
            <div class="px-4 py-2 border-b border-line">
              <div class="text-[13px] font-semibold">{{ session.user().name }}</div>
              <div class="text-xs text-subtle">{{ 'roles.' + session.role() | t }}</div>
            </div>
            <div
              class="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-subtle"
            >
              {{ 'shell.demoRole' | t }}
            </div>
            @for (u of users(); track u.id) {
              <button
                type="button"
                data-close
                class="w-full flex items-center gap-2.5 px-4 py-1.5 text-left hover:bg-surface-3 cursor-pointer"
                (click)="session.switchUser(u.id)"
              >
                <app-avatar [name]="u.name" [size]="22" /><span class="flex-1 text-[12.5px]"
                  >{{ u.name }} <span class="text-subtle">· {{ 'roles.' + u.role | t }}</span></span
                >
              </button>
            }
          </app-dropdown>
        </div>
      </header>
      <main class="flex-1 w-full max-w-6xl mx-auto px-4 py-5 pb-24 md:pb-8"><router-outlet /></main>
      <nav
        class="md:hidden fixed bottom-0 inset-x-0 z-20 bg-surface border-t border-line grid grid-cols-5"
      >
        @for (n of nav().slice(0, 5); track n.key) {
          <a
            [routerLink]="n.route"
            routerLinkActive="!text-accent"
            [routerLinkActiveOptions]="{ exact: n.route === '/portal' }"
            class="flex flex-col items-center justify-center gap-0.5 h-16 text-[10.5px] text-subtle"
          >
            <app-icon [name]="n.icon" [size]="19" />{{ 'portalNav.' + n.key | t }}
          </a>
        }
      </nav>
    </div>
    @if (presentation.active()) {
      <app-presentation-panel />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalShellComponent {
  protected readonly session = inject(SessionService);
  protected readonly i18n = inject(I18nService);
  protected readonly theme = inject(ThemeService);
  protected readonly data = inject(ScopedData);
  protected readonly presentation = inject(PresentationService);
  private readonly store = inject(DemoStore);
  private readonly router = inject(Router);
  private readonly workflow = inject(WorkflowService);
  protected readonly nav = computed(() => PORTAL_NAV.filter((n) => !n.feature || this.session.hasFeature(n.feature)));
  protected readonly client = computed(() => this.data.client(this.session.clientId()));
  protected readonly users = computed(() => this.store.state().users);
  protected readonly unread = computed(
    () => this.data.notifications().filter((n) => !n.read).length,
  );

  open(id: string, link: string | null): void {
    this.workflow.markNotificationsRead([id]);
    if (link) this.router.navigateByUrl(link);
  }
}
