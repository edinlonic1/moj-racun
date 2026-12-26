import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { SessionService } from '../core/auth/session.service';
import { DemoStore } from '../core/data/demo-store';
import { ScopedData } from '../core/data/scoped-data';
import { I18nService } from '../core/i18n/i18n.service';
import { AgoPipe, TranslatePipe } from '../core/i18n/pipes';
import {
  ConfirmService,
  LayoutService,
  PresentationService,
  ThemeService,
  ToastService,
} from '../core/ui/ui.services';
import { WorkflowService } from '../core/workflows/workflow.service';
import { PresentationPanelComponent } from '../features/presentation/presentation-panel';
import { DropdownComponent } from '../shared/ui/dropdown';
import { IconComponent } from '../shared/ui/icon';
import { AvatarComponent } from '../shared/ui/primitives';
import { GlobalSearchComponent } from './global-search';
import { NAV, NavItem } from './nav';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    TranslatePipe,
    AgoPipe,
    DropdownComponent,
    AvatarComponent,
    GlobalSearchComponent,
    PresentationPanelComponent,
  ],
  templateUrl: './shell.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  protected readonly session = inject(SessionService);
  protected readonly i18n = inject(I18nService);
  protected readonly theme = inject(ThemeService);
  protected readonly layout = inject(LayoutService);
  protected readonly presentation = inject(PresentationService);
  protected readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly workflow = inject(WorkflowService);

  protected readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => (e as NavigationEnd).urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly nav = computed(() => NAV.filter((n) => this.session.can(n.section)));
  /** Modules this role could use but the office's plan does not include (shown as a count on the plan card). */
  protected readonly lockedCount = computed(
    () => NAV.filter((n) => this.session.roleCan(n.section) && this.session.inEdition(n.section) && !this.session.hasFeature(n.section)).length,
  );
  private readonly expanded = signal<Set<string>>(new Set());
  protected readonly users = computed(() => this.store.state().users);
  protected readonly unread = computed(
    () => this.data.notifications().filter((n) => !n.read).length,
  );

  protected readonly breadcrumbs = computed(() => {
    const url = this.url().split('?')[0];
    for (const item of NAV) {
      const child = item.children?.find((c) => url.startsWith(c.route));
      if (child) return [`nav.${item.key}`, `nav.${child.key}`];
      if (item.route && url.startsWith(item.route)) return [`nav.${item.key}`];
    }
    return [];
  });

  isGroupOpen(item: NavItem): boolean {
    return (
      this.expanded().has(item.key) || !!item.children?.some((c) => this.url().startsWith(c.route))
    );
  }

  toggleGroup(item: NavItem): void {
    if (this.layout.sidebarCollapsed()) {
      this.layout.sidebarCollapsed.set(false);
    }
    this.expanded.update((s) => {
      const next = new Set(s);
      if (next.has(item.key) && !item.children?.some((c) => this.url().startsWith(c.route)))
        next.delete(item.key);
      else next.add(item.key);
      return next;
    });
  }

  openNotification(id: string, link: string | null): void {
    this.workflow.markNotificationsRead([id]);
    if (link) this.router.navigateByUrl(link);
  }

  markAllRead(): void {
    this.workflow.markNotificationsRead(this.data.notifications().map((n) => n.id));
  }

  switchUser(id: string): void {
    this.session.switchUser(id);
    this.toast.info('shell.switchedRole', {
      name: this.users().find((u) => u.id === id)?.name ?? '',
    });
  }

  switchOffice(id: string): void {
    this.session.switchOffice(id);
    this.router.navigateByUrl('/dashboard');
    this.toast.info('shell.switchedOffice', { name: this.session.office().name });
  }

  async resetDemo(): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'shell.resetTitle',
      messageKey: 'shell.resetMessage',
      confirmKey: 'shell.resetConfirm',
      danger: true,
    });
    if (!ok) return;
    this.store.reset();
    this.toast.success('shell.resetDone');
  }

  @HostListener('document:keydown', ['$event'])
  shortcuts(e: KeyboardEvent): void {
    const typing = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.layout.searchOpen.set(true);
    } else if (!typing && e.key === '/') {
      e.preventDefault();
      this.layout.searchOpen.set(true);
    } else if (e.altKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      this.i18n.toggle();
    } else if (e.altKey && e.key.toLowerCase() === 't') {
      e.preventDefault();
      this.theme.toggle();
    }
  }
}
