import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DemoStore } from '../data/demo-store';
import { Office, User } from '../data/models';
import { Action, Feature, ROLE_ACTIONS, ROLE_SECTIONS, Section, isClientRole, isRoadmap, planIncludes } from './permissions';

const KEY = 'mojracun.session';

interface SessionPrefs {
  userId: string;
  officeId: string | null;
  /** Demo only: show modules planned for later versions. */
  roadmap?: boolean;
}

/**
 * Simulated authentication: the demo role switcher picks a seeded user.
 * Production: replace with real auth (OIDC) and enforce everything here again on the server.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly store = inject(DemoStore);
  private readonly router = inject(Router);
  private readonly prefs = signal<SessionPrefs>(this.load());

  readonly user = computed<User>(() => {
    const users = this.store.state().users;
    return (
      users.find((u) => u.id === this.prefs().userId) ?? users.find((u) => u.id === 'u-owner')!
    );
  });
  readonly role = computed(() => this.user().role);
  readonly isClient = computed(() => isClientRole(this.role()));
  readonly isPlatformAdmin = computed(() => this.role() === 'platform_admin');

  /** Offices the current user may switch between. */
  readonly offices = computed<Office[]>(() => {
    const u = this.user();
    const all = this.store.state().offices;
    if (u.role === 'platform_admin') return all;
    if (u.clientId) {
      const client = this.store.state().clients.find((c) => c.id === u.clientId);
      return all.filter((o) => o.id === client?.officeId);
    }
    return all.filter((o) => u.officeIds.includes(o.id));
  });

  readonly officeId = computed<string>(() => {
    const allowed = this.offices();
    const wanted = this.prefs().officeId;
    return (allowed.find((o) => o.id === wanted) ?? allowed[0])?.id ?? 'o1';
  });
  readonly office = computed(() =>
    this.store.state().offices.find((o) => o.id === this.officeId())!,
  );
  /** Business client the user is bound to (portal roles). */
  readonly clientId = computed<string | null>(() => this.user().clientId ?? null);
  /** Staff record of the current user, if any. */
  readonly employeeId = computed<string | null>(() => this.user().employeeId ?? null);

  constructor() {
    effect(() => localStorage.setItem(KEY, JSON.stringify(this.prefs())));
  }

  /** Role may use the section AND the office's plan includes it. */
  can(section: Section): boolean {
    return this.roleCan(section) && this.hasFeature(section);
  }

  /** Role-only check (used to tell "locked by plan" apart from "not for your role"). */
  roleCan(section: Section): boolean {
    return ROLE_SECTIONS[this.role()].includes(section);
  }

  /** Demo switch: roadmap modules visible (otherwise the pilot edition scope applies). */
  readonly showRoadmap = computed(() => !!this.prefs().roadmap);

  setRoadmap(on: boolean): void {
    this.prefs.update((p) => ({ ...p, roadmap: on }));
    // Guards only run on navigation: leave a roadmap screen that just disappeared.
    if (!on && this.router.url.split(/[/?#]/).some((seg) => isRoadmap(seg as Feature))) {
      this.router.navigateByUrl(this.homeUrl());
    }
  }

  /** Part of the shipped edition (pilot scope, or roadmap shown in the demo). */
  inEdition(feature: Feature): boolean {
    return !isRoadmap(feature) || this.showRoadmap();
  }

  /** Edition + subscription check for the active office; the platform operator is never plan-limited. */
  hasFeature(feature: Feature): boolean {
    return this.inEdition(feature) && (this.isPlatformAdmin() || planIncludes(this.office().plan, feature));
  }

  allowed(action: Action): boolean {
    if (action === 'automation.manage' && !this.hasFeature('automation')) return false;
    return ROLE_ACTIONS[this.role()].includes(action);
  }

  switchUser(userId: string): void {
    this.prefs.update((p) => ({ ...p, userId, officeId: null }));
    this.router.navigateByUrl(this.homeUrl());
  }

  switchOffice(officeId: string): void {
    if (!this.offices().some((o) => o.id === officeId)) return;
    this.prefs.update((p) => ({ ...p, officeId }));
  }

  homeUrl(): string {
    if (this.isClient()) return '/portal';
    if (this.isPlatformAdmin()) return '/admin';
    return '/dashboard';
  }

  private load(): SessionPrefs {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw) as SessionPrefs;
    } catch {
      // ignore
    }
    return { userId: 'u-owner', officeId: 'o1' };
  }
}
