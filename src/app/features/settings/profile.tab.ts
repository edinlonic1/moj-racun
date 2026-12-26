import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ThemeService, ToastService } from '../../core/ui/ui.services';
import { AvatarComponent } from '../../shared/ui/primitives';
import { IconComponent } from '../../shared/ui/icon';

const PREFS_KEY = 'mojracun.notifPrefs';
const MODE_KEY = 'mojracun.themeMode';
type NotifKey = 'deadlines' | 'documents' | 'tasks' | 'grants' | 'digest';
type ThemeMode = 'light' | 'dark' | 'system';
const NOTIF_KEYS: NotifKey[] = ['deadlines', 'documents', 'tasks', 'grants', 'digest'];

@Component({
  selector: 'app-settings-profile',
  imports: [AvatarComponent, IconComponent, ...I18N_PIPES],
  template: `
    <div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'settings.profile.account' | t }}</h2></div>
        <div class="card-body space-y-4">
          <div class="flex items-center gap-3">
            <app-avatar [name]="session.user().name" [size]="48" />
            <div class="min-w-0">
              <div class="font-semibold text-fg">{{ session.user().name }}</div>
              <div class="text-[13px] text-muted truncate">{{ session.user().email }}</div>
              <span class="badge badge-accent mt-1">{{ 'roles.' + session.role() | t }}</span>
            </div>
          </div>
          <dl class="grid grid-cols-[120px_1fr] gap-y-2 text-[13px]">
            <dt class="text-muted">{{ 'settings.profile.office' | t }}</dt>
            <dd>{{ session.office().name }}</dd>
            <dt class="text-muted">{{ 'common.email' | t }}</dt>
            <dd>{{ session.user().email }}</dd>
          </dl>
          <p class="text-xs text-subtle">{{ 'settings.profile.sessionHint' | t }}</p>
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'settings.profile.appearance' | t }}</h2></div>
        <div class="card-body space-y-5">
          <div>
            <div class="label">{{ 'settings.profile.language' | t }}</div>
            <div class="flex gap-2">
              @for (l of langs; track l.code) {
                <button type="button" class="chip" [class.active]="i18n.lang() === l.code" (click)="i18n.setLang(l.code)">
                  <app-icon name="languages" [size]="14" /> {{ l.label }}
                </button>
              }
            </div>
          </div>
          <div>
            <div class="label">{{ 'settings.profile.theme' | t }}</div>
            <div class="flex flex-wrap gap-2">
              @for (m of modes; track m.id) {
                <button type="button" class="chip" [class.active]="mode() === m.id" (click)="setMode(m.id)">
                  <app-icon [name]="m.icon" [size]="14" /> {{ 'settings.profile.theme_' + m.id | t }}
                </button>
              }
            </div>
          </div>
        </div>
      </section>

      <section class="card lg:col-span-2">
        <div class="card-header"><h2 class="card-title">{{ 'settings.profile.notifications' | t }}</h2></div>
        <div class="card-body divide-y divide-line">
          @for (k of notifKeys; track k) {
            <div class="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div>
                <div class="text-[13px] font-medium text-fg">{{ 'settings.profile.notif.' + k | t }}</div>
                <div class="text-xs text-muted">{{ 'settings.profile.notif.' + k + 'Hint' | t }}</div>
              </div>
              <button
                type="button"
                role="switch"
                [attr.aria-checked]="prefs()[k]"
                [attr.aria-label]="'settings.profile.notif.' + k | t"
                class="relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer"
                [class]="prefs()[k] ? 'bg-accent' : 'bg-surface-3 border border-line-strong'"
                (click)="toggle(k)"
              >
                <span
                  class="absolute top-0.5 size-5 rounded-full bg-white shadow transition-all"
                  [class]="prefs()[k] ? 'left-[22px]' : 'left-0.5'"
                ></span>
              </button>
            </div>
          }
        </div>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileTab {
  protected readonly session = inject(SessionService);
  protected readonly i18n = inject(I18nService);
  private readonly theme = inject(ThemeService);
  private readonly toast = inject(ToastService);

  protected readonly langs = [
    { code: 'bs-BA' as const, label: 'Bosanski' },
    { code: 'en-US' as const, label: 'English' },
  ];
  protected readonly modes: { id: ThemeMode; icon: string }[] = [
    { id: 'light', icon: 'sun' },
    { id: 'dark', icon: 'moon' },
    { id: 'system', icon: 'monitor' },
  ];
  protected readonly notifKeys = NOTIF_KEYS;
  protected readonly mode = signal<ThemeMode>(
    (localStorage.getItem(MODE_KEY) as ThemeMode | null) ?? (this.theme.dark() ? 'dark' : 'light'),
  );
  protected readonly prefs = signal<Record<NotifKey, boolean>>(this.loadPrefs());

  protected setMode(m: ThemeMode): void {
    this.mode.set(m);
    localStorage.setItem(MODE_KEY, m);
    // shortcut: 'system' is applied once from the OS preference, not tracked live
    this.theme.dark.set(m === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : m === 'dark');
  }

  protected toggle(k: NotifKey): void {
    this.prefs.update((p) => ({ ...p, [k]: !p[k] }));
    localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs()));
    this.toast.success('settings.profile.notifSaved');
  }

  private loadPrefs(): Record<NotifKey, boolean> {
    const base = { deadlines: true, documents: true, tasks: true, grants: false, digest: false };
    try {
      return { ...base, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Record<NotifKey, boolean>>) };
    } catch {
      return base;
    }
  }
}
