import { Injectable, effect, inject, signal } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';

export type ToastKind = 'success' | 'info' | 'warning' | 'error';
export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

/** Toasts take already-translated text or an i18n key (resolved immediately). */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly i18n = inject(I18nService);
  readonly toasts = signal<Toast[]>([]);
  private seq = 0;

  show(kind: ToastKind, keyOrText: string, params?: Record<string, string | number>): void {
    const id = ++this.seq;
    const message = this.i18n.t(keyOrText, params);
    this.toasts.update((t) => [...t, { id, kind, message }]);
    setTimeout(() => this.dismiss(id), kind === 'error' ? 7000 : 4000);
  }
  success(key: string, params?: Record<string, string | number>) {
    this.show('success', key, params);
  }
  info(key: string, params?: Record<string, string | number>) {
    this.show('info', key, params);
  }
  warning(key: string, params?: Record<string, string | number>) {
    this.show('warning', key, params);
  }
  error(key: string, params?: Record<string, string | number>) {
    this.show('error', key, params);
  }

  dismiss(id: number): void {
    this.toasts.update((t) => t.filter((x) => x.id !== id));
  }
}

export interface ConfirmRequest {
  titleKey: string;
  messageKey: string;
  params?: Record<string, string | number>;
  confirmKey?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly pending = signal<ConfirmRequest | null>(null);

  ask(opts: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
    return new Promise((resolve) => this.pending.set({ ...opts, resolve }));
  }

  answer(ok: boolean): void {
    this.pending()?.resolve(ok);
    this.pending.set(null);
  }
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly dark = signal(localStorage.getItem('mojracun.theme') === 'dark');
  constructor() {
    effect(() => {
      const dark = this.dark();
      document.documentElement.classList.toggle('dark', dark);
      localStorage.setItem('mojracun.theme', dark ? 'dark' : 'light');
    });
  }
  toggle(): void {
    this.dark.update((d) => !d);
  }
}

/** Presentation mode: hides admin chrome and shows the guided demo panel. */
@Injectable({ providedIn: 'root' })
export class PresentationService {
  readonly active = signal(localStorage.getItem('mojracun.presentation') === '1');
  /** Scenario currently guided (1..6) and step index. */
  readonly scenario = signal<number | null>(null);
  readonly step = signal(0);
  readonly panelOpen = signal(false);

  constructor() {
    effect(() => localStorage.setItem('mojracun.presentation', this.active() ? '1' : '0'));
  }

  toggle(): void {
    this.active.update((a) => !a);
    this.panelOpen.set(this.active());
    if (!this.active()) this.scenario.set(null);
  }
}

/** Sidebar / mobile drawer state, global search and command palette visibility. */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  readonly sidebarCollapsed = signal(localStorage.getItem('mojracun.sidebar') === 'collapsed');
  readonly mobileNavOpen = signal(false);
  readonly searchOpen = signal(false);
  constructor() {
    effect(() =>
      localStorage.setItem('mojracun.sidebar', this.sidebarCollapsed() ? 'collapsed' : 'open'),
    );
  }
}
