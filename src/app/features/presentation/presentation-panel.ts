import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore, nowIso } from '../../core/data/demo-store';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, PresentationService, ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { PresentationProgress } from './progress';
import { Audience, SCENARIOS, Scenario, ScenarioStep, takeSnapshot } from './scenarios';

const ROLES = [
  { id: 'u-owner', key: 'owner' },
  { id: 'u-acc', key: 'accountant' },
  { id: 'u-client', key: 'client' },
] as const;

/** Floating guided-demo panel (right side on desktop, bottom sheet on mobile). */
@Component({
  selector: 'app-presentation-panel',
  imports: [IconComponent, ...I18N_PIPES],
  template: `
    @if (!pres.panelOpen()) {
      <button
        type="button"
        class="fixed z-40 right-3 bottom-20 md:bottom-auto md:top-1/2 md:right-0 md:-translate-y-1/2 inline-flex items-center gap-2 h-10 pl-3 pr-4 rounded-full md:rounded-r-none bg-brand text-white shadow-pop text-[13px] font-medium cursor-pointer hover:bg-brand-2"
        (click)="pres.panelOpen.set(true)"
      >
        <app-icon name="presentation" [size]="16" /> {{ 'presentation.title' | t }}
      </button>
    } @else {
      <aside
        class="fixed z-40 flex flex-col bg-surface border border-line shadow-pop animate-in md:right-3 md:top-16 md:bottom-3 md:w-[360px] md:rounded-xl max-md:inset-x-0 max-md:bottom-0 max-md:h-[68vh] max-md:rounded-t-2xl"
        role="complementary"
        [attr.aria-label]="'presentation.title' | t"
      >
        <header class="flex items-center gap-2 px-4 py-3 border-b border-line bg-brand text-white md:rounded-t-xl max-md:rounded-t-2xl">
          <app-icon name="presentation" [size]="17" />
          <div class="flex-1 min-w-0">
            <div class="text-[14px] font-semibold leading-tight">{{ 'presentation.title' | t }}</div>
            <div class="text-[11px] text-white/70">{{ 'presentation.subtitle' | t }}</div>
          </div>
          <button type="button" class="size-8 inline-flex items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" (click)="pres.panelOpen.set(false)" [attr.aria-label]="'presentation.minimize' | t" [attr.title]="'presentation.minimize' | t">
            <app-icon name="chevron-right" [size]="18" class="max-md:rotate-90" />
          </button>
        </header>

        <div class="flex-1 overflow-y-auto">
          <!-- quick controls -->
          <div class="px-4 py-3 space-y-3 border-b border-line">
            <div class="flex items-center gap-2">
              <span class="text-[11px] font-semibold uppercase tracking-wide text-subtle w-14">{{ 'presentation.language' | t }}</span>
              <div class="flex rounded-lg border border-line p-0.5">
                <button type="button" class="h-7 px-3 rounded-md text-[12px] font-semibold cursor-pointer" [class]="i18n.lang() === 'bs-BA' ? 'bg-accent text-white' : 'text-muted'" (click)="i18n.setLang('bs-BA')">BS</button>
                <button type="button" class="h-7 px-3 rounded-md text-[12px] font-semibold cursor-pointer" [class]="i18n.lang() === 'en-US' ? 'bg-accent text-white' : 'text-muted'" (click)="i18n.setLang('en-US')">EN</button>
              </div>
              <button type="button" class="btn btn-ghost btn-sm ml-auto" (click)="reset()"><app-icon name="rotate-ccw" [size]="13" /> {{ 'presentation.reset' | t }}</button>
            </div>
            <div>
              <div class="text-[11px] font-semibold uppercase tracking-wide text-subtle mb-1.5">{{ 'presentation.actingAs' | t }}</div>
              <div class="grid grid-cols-3 gap-1.5">
                @for (r of roles; track r.id) {
                  <button type="button" class="chip justify-center flex-col !h-auto py-1.5 !gap-0" [class.active]="session.user().id === r.id" (click)="switchRole(r.id)">
                    <span class="text-[12px] font-semibold">{{ 'presentation.role.' + r.key | t }}</span>
                    <span class="text-[10.5px] opacity-70 truncate max-w-full">{{ userName(r.id) }}</span>
                  </button>
                }
              </div>
            </div>
            <label class="flex items-start gap-2 cursor-pointer text-[12.5px]">
              <input type="checkbox" class="mt-0.5 accent-[var(--accent)]" [checked]="session.showRoadmap()" (change)="session.setRoadmap($any($event.target).checked)" />
              <span>
                <span class="font-medium">{{ 'presentation.roadmap' | t }}</span>
                <span class="block text-[11px] text-subtle">{{ 'presentation.roadmapHint' | t }}</span>
              </span>
            </label>
          </div>

          <!-- scenarios -->
          <div class="px-4 py-3 space-y-2">
            <div class="text-[11px] font-semibold uppercase tracking-wide text-subtle">{{ 'presentation.scenarios' | t }}</div>
            @for (sc of scenarios(); track sc.id; let n = $index) {
              <section class="rounded-lg border" [class]="pres.scenario() === sc.id ? 'border-accent/50 bg-accent-soft/40' : 'border-line'">
                <button type="button" class="w-full flex items-center gap-3 px-3 py-2.5 text-left cursor-pointer" [attr.aria-expanded]="pres.scenario() === sc.id" (click)="select(sc)">
                  <span class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"><app-icon [name]="sc.icon" [size]="16" /></span>
                  <span class="flex-1 min-w-0">
                    <span class="block text-[13px] font-semibold text-fg">{{ n + 1 }}. {{ 'presentation.s' + sc.id + '.title' | t }}</span>
                    @if (pres.scenario() !== sc.id) {
                      <span class="block text-xs text-muted truncate">{{ 'presentation.s' + sc.id + '.desc' | t }}</span>
                    }
                  </span>
                  <app-icon [name]="pres.scenario() === sc.id ? 'chevron-up' : 'chevron-down'" [size]="15" class="text-subtle" />
                </button>

                @if (pres.scenario() === sc.id) {
                  <div class="px-3 pb-3">
                    <p class="text-xs text-muted mb-3">{{ 'presentation.s' + sc.id + '.desc' | t }}</p>
                    <ol class="space-y-1.5">
                      @for (st of sc.steps; track $index; let i = $index) {
                        <li class="rounded-lg px-2.5 py-2" [class]="i === pres.step() ? 'bg-surface border border-accent/40 shadow-sm' : ''">
                          <button type="button" class="flex w-full items-start gap-2.5 text-left cursor-pointer" (click)="jump(sc, i)">
                            <span class="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                              [class]="done()[i] ? 'bg-success text-white' : i === pres.step() ? 'bg-accent text-white' : i < pres.step() ? 'bg-surface-3 text-muted' : 'border border-line-strong text-subtle'">
                              @if (done()[i]) { <app-icon name="check" [size]="12" /> } @else { {{ i + 1 }} }
                            </span>
                            <span class="min-w-0">
                              <span class="block text-[13px] font-medium" [class]="i === pres.step() ? 'text-fg' : 'text-muted'">{{ 'presentation.s' + sc.id + '.step' + (i + 1) + '.title' | t }}</span>
                              @if (i === pres.step()) {
                                <span class="block text-xs text-muted mt-0.5">{{ 'presentation.s' + sc.id + '.step' + (i + 1) + '.text' | t }}</span>
                              }
                            </span>
                          </button>
                          @if (i === pres.step()) {
                            <div class="mt-2.5 flex items-center gap-2 pl-7">
                              <button type="button" class="btn btn-primary btn-sm" (click)="go(sc, i)"><app-icon name="arrow-right" [size]="13" /> {{ 'presentation.takeMeThere' | t }}</button>
                              <button type="button" class="btn btn-ghost btn-sm" [disabled]="i === 0" (click)="jump(sc, i - 1)"><app-icon name="arrow-left" [size]="13" /> {{ 'common.back' | t }}</button>
                              <button type="button" class="btn btn-ghost btn-sm" [disabled]="i === sc.steps.length - 1" (click)="jump(sc, i + 1)">{{ 'presentation.next' | t }} <app-icon name="chevron-right" [size]="13" /></button>
                            </div>
                          }
                        </li>
                      }
                    </ol>
                    <div class="mt-3 flex items-center justify-between text-xs text-muted">
                      <span>{{ 'presentation.progress' | t: { done: doneCount(), total: sc.steps.length } }}</span>
                      <button type="button" class="btn btn-ghost btn-sm" (click)="restart(sc)"><app-icon name="rotate-ccw" [size]="12" /> {{ 'presentation.restart' | t }}</button>
                    </div>
                  </div>
                }
              </section>
            }
          </div>
        </div>
        <footer class="px-4 py-2 border-t border-line text-[11px] text-subtle">{{ 'presentation.footer' | t }}</footer>
      </aside>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresentationPanelComponent {
  protected readonly pres = inject(PresentationService);
  protected readonly session = inject(SessionService);
  protected readonly i18n = inject(I18nService);
  private readonly store = inject(DemoStore);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly progress = inject(PresentationProgress);

  protected readonly roles = ROLES;
  private readonly audience = computed<Audience>(() => (this.session.isClient() ? 'client' : 'staff'));
  /** Scenarios for the identity being presented; a running cross-role scenario stays listed while it hops into the portal. */
  protected readonly scenarios = computed(() =>
    SCENARIOS.filter(
      (s) =>
        (s.audience === this.audience() && (!s.roadmap || this.session.showRoadmap())) ||
        s.id === this.pres.scenario(),
    ),
  );
  private readonly current = computed(() => SCENARIOS.find((s) => s.id === this.pres.scenario()) ?? null);

  /** Derived completion per step of the selected scenario. */
  protected readonly done = computed<boolean[]>(() => {
    const sc = this.current();
    const snap = this.progress.snapshot();
    const state = this.store.state();
    return sc ? sc.steps.map((st) => !!(snap && st.done?.(state, snap))) : [];
  });
  protected readonly doneCount = computed(() => this.done().filter(Boolean).length);

  protected userName(id: string): string {
    return this.store.state().users.find((u) => u.id === id)?.name ?? id;
  }

  protected switchRole(id: string): void {
    if (this.session.user().id === id) return;
    this.session.switchUser(id);
    // A deliberate identity switch starts fresh: drop a scenario that does not belong to the new audience.
    const sc = SCENARIOS.find((s) => s.id === this.pres.scenario());
    if (sc && sc.audience !== this.audience()) this.pres.scenario.set(null);
    this.toast.info('shell.switchedRole', { name: this.userName(id) });
  }

  protected select(sc: Scenario): void {
    if (this.pres.scenario() === sc.id) {
      this.pres.scenario.set(null);
      return;
    }
    this.restart(sc);
  }

  protected restart(sc: Scenario): void {
    this.progress.snapshot.set(takeSnapshot(this.store.state(), nowIso()));
    this.pres.scenario.set(sc.id);
    this.pres.step.set(0);
  }

  protected jump(sc: Scenario, i: number): void {
    this.pres.step.set(i);
    this.go(sc, i);
  }

  protected go(sc: Scenario, i: number): void {
    const step: ScenarioStep = sc.steps[i];
    // staff steps need an office user: leave client/platform-admin identities automatically
    const wanted = step.role ?? (this.session.isClient() || this.session.isPlatformAdmin() ? 'u-owner' : null);
    if (wanted && this.session.user().id !== wanted) {
      this.session.switchUser(wanted);
      this.toast.info('shell.switchedRole', { name: this.userName(wanted) });
    }
    void this.router.navigateByUrl(step.route(this.store.state(), this.progress.snapshot()));
  }

  protected async reset(): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'shell.resetTitle',
      messageKey: 'shell.resetMessage',
      confirmKey: 'shell.resetConfirm',
      danger: true,
    });
    if (!ok) return;
    this.store.reset();
    this.pres.scenario.set(null);
    this.pres.step.set(0);
    this.progress.snapshot.set(null);
    this.toast.success('shell.resetDone');
  }
}
