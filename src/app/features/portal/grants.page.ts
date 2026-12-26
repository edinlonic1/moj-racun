import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { daysBetween } from '../../core/data/dates';
import { MatchResult } from '../../core/data/grant-matching';
import { ScopedData } from '../../core/data/scoped-data';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { GrantsService } from '../grants/grants.service';
import { PortalService } from './portal.service';

@Component({
  selector: 'app-portal-grants',
  imports: [...I18N_PIPES, IconComponent, EmptyStateComponent, StatusBadgeComponent],
  template: `
    <div class="flex items-center gap-2 mb-1"><h1 class="text-2xl font-semibold tracking-tight">{{ 'portal.grants.title' | t }}</h1><span class="badge badge-accent">MojPoticaj</span></div>
    <p class="text-[13.5px] text-muted mb-5">{{ 'portal.grants.subtitle' | t }}</p>

    @if (apps().length) {
      <section class="mb-6">
        <h2 class="text-sm font-semibold mb-2">{{ 'portal.grants.myApplications' | t }}</h2>
        <div class="space-y-2.5">
          @for (a of apps(); track a.id) {
            <div class="card rounded-2xl p-4">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0"><div class="text-[14px] font-semibold">{{ title(a.grantId) }}</div>
                  <div class="text-xs text-muted mt-0.5">{{ 'portal.grants.requested' | t }}: <span class="tabular">{{ a.amountRequested | money }}</span></div></div>
                <app-status domain="application" [value]="a.status" />
              </div>
              <ol class="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-line pt-3">
                @for (h of a.history; track $index) {
                  <li class="text-xs text-muted flex items-center gap-1.5"><app-icon name="check-circle-2" [size]="13" class="text-success" />{{ 'status.application.' + h.status | t }} · {{ h.at.slice(0, 10) | date }}</li>
                }
              </ol>
            </div>
          }
        </div>
      </section>
    }

    <h2 class="text-sm font-semibold mb-2">{{ 'portal.grants.matched' | t }}</h2>
    <div class="space-y-3">
      @for (m of p.matches(); track m.grantId) {
        <article class="card rounded-2xl p-4">
          <div class="flex items-start gap-3">
            <span class="size-12 rounded-full bg-success-soft text-success inline-flex items-center justify-center text-[13px] font-bold shrink-0 tabular" [attr.aria-label]="'portal.grants.match' | t">{{ m.score }}%</span>
            <div class="flex-1 min-w-0">
              <h3 class="text-[14.5px] font-semibold leading-snug">{{ title(m.grantId) }}</h3>
              <div class="text-xs text-muted mt-0.5">{{ grant(m.grantId)?.institution }} · {{ 'portal.grants.deadline' | t: { date: (grant(m.grantId)?.deadline | date), n: left(m) } }}</div>
              <div class="text-[13px] mt-1 tabular">{{ grant(m.grantId)?.amountMin | money: 'BAM' : true }} – {{ grant(m.grantId)?.amountMax | money: 'BAM' : true }}</div>
            </div>
          </div>
          <button type="button" class="mt-3 text-xs text-accent font-medium cursor-pointer" (click)="toggle(m.grantId)">{{ expanded() === m.grantId ? ('portal.grants.hideReasons' | t) : ('portal.grants.whyMatch' | t) }}</button>
          @if (expanded() === m.grantId) {
            <ul class="mt-2 space-y-1">
              @for (r of m.reasons; track r.key) { <li class="text-[13px] flex gap-2"><app-icon name="check" [size]="14" class="text-success mt-0.5 shrink-0" />{{ 'grants.match.' + r.key | t: r.params }}</li> }
            </ul>
          }
          <div class="mt-3">
            @if (applied(m.grantId)) {
              <span class="inline-flex items-center gap-1.5 text-[13px] text-success font-medium"><app-icon name="check-circle-2" [size]="15" /> {{ 'portal.grants.interestSent' | t }}</span>
            } @else {
              <button type="button" class="btn btn-primary h-10 w-full sm:w-auto" (click)="interested(m.grantId)"><app-icon name="hand-coins" /> {{ 'portal.grants.interested' | t }}</button>
            }
          </div>
        </article>
      } @empty { <div class="card rounded-2xl"><app-empty icon="gift" [title]="'portal.grants.none' | t" /></div> }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalGrantsPage {
  protected readonly p = inject(PortalService);
  private readonly data = inject(ScopedData);
  private readonly g = inject(GrantsService);
  private readonly wf = inject(WorkflowService);
  private readonly i18n = inject(I18nService);
  protected readonly expanded = signal<string | null>(null);
  protected readonly apps = computed(() => [...this.data.grantApplications()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));

  protected grant(id: string) {
    return this.data.grants().find((x) => x.id === id);
  }
  protected title(id: string): string {
    return this.g.title(id);
  }
  protected left(m: MatchResult): number {
    return daysBetween(this.p.today, this.grant(m.grantId)?.deadline ?? this.p.today);
  }
  protected toggle(id: string): void {
    this.expanded.update((e) => (e === id ? null : id));
  }
  protected applied(grantId: string): boolean {
    return this.apps().some((a) => a.grantId === grantId);
  }
  protected interested(grantId: string): void {
    const c = this.p.client();
    if (!c || this.applied(grantId)) return;
    const app = this.g.startApplication(grantId, c.id, false);
    if (app) this.wf.notify(null, 'applicationUpdate', { grant: this.i18n.text(this.grant(grantId)!.title) }, '/grants', c.officeId);
  }
}
