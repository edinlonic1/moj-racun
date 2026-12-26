import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { daysBetween } from '../../core/data/dates';
import { grantStatus } from '../../core/data/grant-matching';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { GrantsService } from './grants.service';
import { CountdownComponent, MatchRingComponent } from './ui/grant-ui';

@Component({
  selector: 'app-grant-detail-page',
  imports: [
    ...I18N_PIPES,
    RouterLink,
    IconComponent,
    EmptyStateComponent,
    NoticeComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
    CountdownComponent,
    MatchRingComponent,
  ],
  template: `
    <div class="page">
      <a routerLink="/grants" class="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg mb-3"><app-icon name="arrow-left" [size]="14" />{{ 'grants.detail.back' | t }}</a>
      @if (grant(); as gr) {
        <app-page-header [title]="gr.title | lt" [subtitle]="gr.institution + ' · ' + (gr.area | lt)">
          <app-status domain="grant" [value]="status()" />
          <span class="badge badge-accent">{{ 'enums.grantCategory.' + gr.category | t }}</span>
        </app-page-header>
        <app-notice tone="warning"><strong>{{ 'grants.fictionalTitle' | t }}</strong> {{ 'grants.fictionalNotice' | t }}</app-notice>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-3 mt-4">
          <div class="lg:col-span-2 space-y-4">
            <section class="card card-body !pt-4">
              <p class="text-[14px] text-fg">{{ gr.summary | lt }}</p>
              <dl class="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-[13px]">
                <div><dt class="text-xs text-subtle">{{ 'grants.amount' | t }}</dt><dd class="font-semibold tabular">{{ gr.amountMin | money }} – {{ gr.amountMax | money }}</dd></div>
                <div><dt class="text-xs text-subtle">{{ 'grants.detail.cofinancing' | t }}</dt><dd class="font-semibold tabular">{{ gr.cofinancingPct }}%</dd></div>
                <div><dt class="text-xs text-subtle">{{ 'grants.detail.totalBudget' | t }}</dt><dd class="font-semibold tabular">{{ gr.totalBudget | money: 'BAM' : true }}</dd></div>
                <div><dt class="text-xs text-subtle">{{ 'grants.detail.published' | t }}</dt><dd class="font-semibold tabular">{{ gr.publishedAt | date }}</dd></div>
                <div><dt class="text-xs text-subtle">{{ 'grants.deadline' | t }}</dt><dd class="font-semibold tabular">{{ gr.deadline | date }}</dd><app-countdown [days]="daysLeft()" [status]="status()" /></div>
                <div class="col-span-2"><dt class="text-xs text-subtle">{{ 'grants.detail.source' | t }}</dt>
                  <dd><a [attr.href]="gr.sourceUrl" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-accent hover:underline">{{ gr.sourceUrl }}<app-icon name="external-link" [size]="13" /></a>
                  <span class="badge badge-demo ml-2">{{ 'grants.detail.placeholder' | t }}</span></dd></div>
              </dl>
            </section>

            <section class="card">
              <div class="card-header"><h2 class="card-title">{{ 'grants.detail.criteria' | t }}</h2></div>
              <ul class="card-body space-y-2">
                @for (c of gr.criteria; track $index) {
                  <li class="flex gap-2 text-[13px]"><app-icon name="check" [size]="15" class="text-success mt-0.5 shrink-0" />{{ c | lt }}</li>
                }
              </ul>
            </section>

            <section class="card">
              <div class="card-header"><h2 class="card-title">{{ 'grants.detail.documents' | t }}</h2><span class="text-xs text-muted">{{ 'grants.detail.checklistHint' | t }}</span></div>
              <ul class="card-body space-y-2">
                @for (d of gr.requiredDocuments; track $index) {
                  <li><label class="flex items-center gap-2.5 text-[13px] cursor-pointer"><input type="checkbox" [checked]="checked().has($index)" (change)="toggle($index)" /><span [class.line-through]="checked().has($index)" [class.text-subtle]="checked().has($index)">{{ d | lt }}</span></label></li>
                }
              </ul>
            </section>
          </div>

          <section class="card self-start">
            <div class="card-header"><h2 class="card-title">{{ 'grants.detail.matchingClients' | t }}</h2><span class="badge badge-success">{{ eligibleCount() }}</span></div>
            <ul class="divide-y divide-line">
              @for (m of matches(); track m.clientId) {
                <li class="px-5 py-3 flex items-center gap-3">
                  <app-match-ring [score]="m.score" [size]="38" />
                  <div class="min-w-0 flex-1">
                    <a [routerLink]="['/grants']" [queryParams]="{ client: m.clientId }" class="text-[13px] font-medium hover:text-accent truncate block">{{ clientName(m.clientId) }}</a>
                    <div class="text-xs text-subtle">{{ (m.eligible ? 'grants.match.eligible' : 'grants.match.notEligible') | t }}</div>
                  </div>
                  @if (g.applicationFor(gr.id, m.clientId); as app) {
                    <app-status domain="application" [value]="app.status" />
                  } @else {
                    <button type="button" class="btn btn-secondary btn-sm" [disabled]="status() === 'closed'" (click)="g.startApplication(gr.id, m.clientId)">{{ 'grants.match.start' | t }}</button>
                  }
                </li>
              } @empty {
                <li><app-empty icon="target" [title]="'grants.detail.noMatches' | t" /></li>
              }
            </ul>
          </section>
        </div>
      } @else {
        <div class="card"><app-empty icon="gift" [title]="'grants.detail.notFound' | t" /></div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrantDetailPage {
  protected readonly g = inject(GrantsService);
  private readonly data = inject(ScopedData);
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('id') ?? '')), { initialValue: '' });
  protected readonly grant = computed(() => this.g.grant(this.id()));
  protected readonly status = computed(() => {
    const gr = this.grant();
    return gr ? grantStatus(gr, this.g.today) : 'closed';
  });
  protected readonly daysLeft = computed(() => {
    const gr = this.grant();
    return gr ? daysBetween(this.g.today, gr.deadline) : 0;
  });
  /** Top 12 clients by score; eligible ones first. */
  protected readonly matches = computed(() =>
    this.g
      .matchesForGrant(this.id())
      .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score)
      .slice(0, 12),
  );
  protected readonly eligibleCount = computed(() => this.g.matchesForGrant(this.id()).filter((m) => m.eligible).length);
  protected readonly checked = signal<Set<number>>(new Set());

  protected clientName(id: string): string {
    return this.data.client(id)?.name ?? '—';
  }
  protected toggle(i: number): void {
    this.checked.update((s) => {
      const n = new Set(s);
      if (!n.delete(i)) n.add(i);
      return n;
    });
  }
}
