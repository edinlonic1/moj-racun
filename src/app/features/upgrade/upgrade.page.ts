import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FEATURE_MIN_PLAN, Feature, PLAN_ORDER } from '../../core/auth/permissions';
import { SessionService } from '../../core/auth/session.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { IconComponent } from '../../shared/ui/icon';
import { PLANS } from '../admin/plans';

/** Shown when a module exists for the role but is not in the office's plan, or is planned for a later version. */
@Component({
  selector: 'app-upgrade-page',
  imports: [...I18N_PIPES, RouterLink, IconComponent],
  template: `
    <div class="page">
      @if (roadmap()) {
        <div class="card max-w-2xl mx-auto mt-6 p-8 text-center">
          <span class="mx-auto inline-flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <app-icon name="flag" [size]="22" />
          </span>
          <h1 class="mt-4 text-xl font-semibold tracking-tight">{{ 'upgrade.roadmap.title' | t: { module: (moduleKey() | t) } }}</h1>
          <p class="mt-2 text-[13.5px] text-muted">{{ 'upgrade.roadmap.text' | t }}</p>
          <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
            <a class="btn btn-primary" [routerLink]="session.homeUrl()">{{ 'upgrade.back' | t }}</a>
            <button type="button" class="btn btn-secondary" (click)="preview()">
              <app-icon name="eye" [size]="15" /> {{ 'upgrade.roadmap.preview' | t }}
            </button>
          </div>
          <p class="mt-4 text-[11px] text-subtle">{{ 'upgrade.roadmap.demoNote' | t }}</p>
        </div>
      } @else {
      <div class="card max-w-2xl mx-auto mt-6 p-8 text-center">
        <span
          class="mx-auto inline-flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent"
        >
          <app-icon name="lock" [size]="22" />
        </span>
        <h1 class="mt-4 text-xl font-semibold tracking-tight">
          {{
            'upgrade.title'
              | t: { module: (moduleKey() | t), plan: ('enums.plan.' + required() | t) }
          }}
        </h1>
        <p class="mt-2 text-[13.5px] text-muted">
          {{ 'upgrade.current' | t: { plan: ('enums.plan.' + session.office().plan | t) } }}
        </p>

        <div class="mt-6 text-left rounded-lg border border-line p-4">
          <div class="text-[11px] font-semibold uppercase tracking-wide text-subtle mb-2">
            {{ 'upgrade.includes' | t: { plan: ('enums.plan.' + required() | t) } }}
          </div>
          <ul class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[13px]">
            @for (f of includes(); track f) {
              <li class="flex gap-2">
                <app-icon name="check" [size]="14" class="mt-0.5 text-success" />
                <span>{{ 'settings.plan.feature.' + f | t }}@if (!session.inEdition($any(f))) { <span class="badge badge-neutral ml-1">{{ 'upgrade.soon' | t }}</span> }</span>
              </li>
            }
          </ul>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
          @if (session.allowed('subscription.manage')) {
            <a class="btn btn-primary" routerLink="/settings/subscription"
              ><app-icon name="sparkles" [size]="15" /> {{ 'upgrade.cta' | t }}</a
            >
          } @else {
            <p class="w-full text-[13px] text-muted mb-1">{{ 'upgrade.askOwner' | t }}</p>
          }
          <a class="btn btn-secondary" [routerLink]="session.homeUrl()">{{ 'upgrade.back' | t }}</a>
        </div>
        <p class="mt-4 text-[11px] text-subtle">{{ 'upgrade.demoNote' | t }}</p>
      </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UpgradePage {
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  /** Route param (component input binding). */
  readonly feature = input<string>('');

  private readonly f = computed(() => this.feature() as Feature);
  protected readonly roadmap = computed(() => !this.session.inEdition(this.f()));
  protected readonly required = computed(
    () => FEATURE_MIN_PLAN[this.f()] ?? PLAN_ORDER[PLAN_ORDER.length - 1],
  );
  protected readonly moduleKey = computed(() =>
    this.f() === 'automation' ? 'settings.plan.feature.automation' : 'nav.' + this.f(),
  );
  protected readonly includes = computed(() => PLANS[this.required()].features);

  /** Demo: reveal roadmap modules and open the one that was asked for. */
  protected preview(): void {
    this.session.setRoadmap(true);
    this.router.navigateByUrl('/' + this.f());
  }
}
