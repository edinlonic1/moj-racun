import { ChangeDetectionStrategy, Component, computed, inject, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { daysBetween } from '../../../core/data/dates';
import { MatchResult, grantStatus } from '../../../core/data/grant-matching';
import { I18N_PIPES } from '../../../core/i18n/pipes';
import { IconComponent } from '../../../shared/ui/icon';
import { EmptyStateComponent } from '../../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge';
import { GrantsService } from '../grants.service';
import { CountdownComponent, MatchRingComponent, heat } from '../ui/grant-ui';

interface MatchView {
  m: MatchResult;
  title: string;
  status: ReturnType<typeof grantStatus>;
  daysLeft: number;
}

@Component({
  selector: 'app-matching-tab',
  imports: [
    ...I18N_PIPES,
    FormsModule,
    RouterLink,
    IconComponent,
    EmptyStateComponent,
    StatusBadgeComponent,
    MatchRingComponent,
    CountdownComponent,
  ],
  template: `
    <div class="card p-3 flex flex-wrap items-end gap-3">
      <div class="flex gap-1 p-1 rounded-lg bg-surface-3" role="group">
        <button type="button" class="btn btn-sm" [class.btn-secondary]="view() === 'client'" [class.btn-ghost]="view() !== 'client'" (click)="view.set('client')"><app-icon name="building-2" [size]="14" />{{ 'grants.match.viewClient' | t }}</button>
        <button type="button" class="btn btn-sm" [class.btn-secondary]="view() === 'matrix'" [class.btn-ghost]="view() !== 'matrix'" (click)="view.set('matrix')"><app-icon name="columns-3" [size]="14" />{{ 'grants.match.viewMatrix' | t }}</button>
      </div>
      @if (view() === 'client') {
        <label class="block"><span class="label">{{ 'common.client' | t }}</span>
          <select class="select w-72" [ngModel]="selected()" (ngModelChange)="clientId.set($event)">
            @for (c of g.clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select></label>
        <label class="inline-flex items-center gap-2 text-[13px] h-9"><input type="checkbox" [ngModel]="onlyEligible()" (ngModelChange)="onlyEligible.set($event)" />{{ 'grants.match.onlyEligible' | t }}</label>
      }
    </div>

    @if (view() === 'client') {
      @if (client(); as c) {
        <div class="mt-4 flex flex-wrap items-center gap-3 text-[13px]">
          <a [routerLink]="['/clients', c.id]" class="font-semibold text-fg hover:text-accent">{{ c.name }}</a>
          <span class="badge badge-neutral">{{ 'enums.industry.' + c.industry | t }}</span>
          <span class="badge badge-neutral">{{ c.municipality }} ({{ c.canton }})</span>
          <span class="badge badge-neutral">{{ 'enums.size.' + c.size | t }}</span>
          <span class="text-muted">{{ 'grants.match.summaryLine' | t: { n: eligibleCount(), total: views().length } }}</span>
        </div>
        <div class="mt-3 grid gap-3 lg:grid-cols-2">
          @for (v of shown(); track v.m.grantId) {
            <article class="card p-4 flex flex-col gap-3">
              <div class="flex items-start gap-3">
                <app-match-ring [score]="v.m.score" [size]="52" />
                <div class="min-w-0 flex-1">
                  <a [routerLink]="['/grants', v.m.grantId]" class="text-[14px] font-semibold text-fg hover:text-accent leading-snug block">{{ v.title }}</a>
                  <div class="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <app-status domain="grant" [value]="v.status" />
                    <app-countdown [days]="v.daysLeft" [status]="v.status" />
                    <span class="badge" [class]="v.m.eligible ? 'badge-success' : 'badge-warning'">{{ (v.m.eligible ? 'grants.match.eligible' : 'grants.match.notEligible') | t }}</span>
                  </div>
                </div>
              </div>
              @if (v.m.reasons.length) {
                <div>
                  <div class="text-[11px] font-semibold uppercase tracking-wide text-subtle mb-1">{{ 'grants.match.why' | t }}</div>
                  <ul class="space-y-1">
                    @for (r of v.m.reasons; track r.key) {
                      <li class="flex gap-2 text-[12.5px]"><app-icon name="check-circle-2" [size]="14" class="text-success mt-0.5 shrink-0" /><span>{{ 'grants.match.' + r.key | t: r.params }}</span></li>
                    }
                  </ul>
                </div>
              }
              @if (v.m.missing.length) {
                <div>
                  <div class="text-[11px] font-semibold uppercase tracking-wide text-subtle mb-1">{{ 'grants.match.missing' | t }}</div>
                  <ul class="space-y-1">
                    @for (r of v.m.missing; track r.key) {
                      <li class="flex gap-2 text-[12.5px]"><app-icon name="x-circle" [size]="14" class="text-danger mt-0.5 shrink-0" /><span>{{ 'grants.match.' + r.key | t: r.params }}</span></li>
                    }
                  </ul>
                </div>
              }
              <div class="rounded-lg bg-accent-soft text-accent text-[12.5px] px-3 py-2 flex items-center gap-2">
                <app-icon name="arrow-right" [size]="14" /><span><strong>{{ 'grants.match.nextAction' | t }}:</strong> {{ 'grants.next.' + v.m.nextAction | t }}</span>
              </div>
              <div class="mt-auto flex flex-wrap items-center gap-2">
                @if (g.applicationFor(v.m.grantId, v.m.clientId); as app) {
                  <span class="inline-flex items-center gap-1.5 text-xs text-muted">{{ 'grants.match.inProgress' | t }} <app-status domain="application" [value]="app.status" /></span>
                } @else {
                  <button type="button" class="btn btn-primary btn-sm" [disabled]="v.status === 'closed'" (click)="g.startApplication(v.m.grantId, v.m.clientId)"><app-icon name="play" [size]="14" />{{ 'grants.match.start' | t }}</button>
                }
                <button type="button" class="btn btn-secondary btn-sm" (click)="g.notifyClient(v.m.clientId, v.m.grantId)"><app-icon name="send" [size]="14" />{{ (g.suggestedTo(v.m.grantId, v.m.clientId) ? 'grants.match.notifyAgain' : 'grants.match.notify') | t }}</button>
                <a class="btn btn-ghost btn-sm" [routerLink]="['/grants', v.m.grantId]">{{ 'grants.match.view' | t }}</a>
              </div>
            </article>
          } @empty {
            <div class="card lg:col-span-2"><app-empty icon="target" [title]="'common.noResults' | t" /></div>
          }
        </div>
      }
    } @else {
      <div class="card mt-4 overflow-x-auto">
        <div class="px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 class="card-title">{{ 'grants.match.matrixTitle' | t }}</h2>
          <div class="flex items-center gap-2 text-xs text-muted">{{ 'grants.match.legendLow' | t }}
            <span class="h-3 w-28 rounded" style="background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 8%, transparent), var(--accent))"></span>
            {{ 'grants.match.legendHigh' | t }}</div>
        </div>
        <table class="table">
          <thead><tr>
            <th>{{ 'common.client' | t }}</th>
            @for (gr of topGrants(); track gr.id) {
              <th class="max-w-28 w-28 !normal-case !tracking-normal"><a [routerLink]="['/grants', gr.id]" class="block truncate hover:text-accent" [attr.title]="gr.title">{{ gr.title }}</a></th>
            }
          </tr></thead>
          <tbody>
            @for (row of matrix(); track row.client.id) {
              <tr>
                <td class="whitespace-nowrap"><button type="button" class="font-medium text-fg hover:text-accent" (click)="pickClient(row.client.id)">{{ row.client.name }}</button></td>
                @for (cell of row.cells; track cell.grantId) {
                  <td class="!p-1.5">
                    <button type="button" class="w-full h-8 rounded-md text-xs font-semibold tabular text-fg hover:ring-2 ring-accent" [style.background]="cell.bg" (click)="pickClient(row.client.id)"
                      [attr.aria-label]="row.client.name + ': ' + cell.score + '%'" [class.border]="cell.eligible" [class.border-accent]="cell.eligible">{{ cell.score }}</button>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
        <p class="px-5 py-3 text-xs text-subtle">{{ 'grants.match.matrixHint' | t }}</p>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchingTab {
  protected readonly g = inject(GrantsService);
  readonly clientId = model('');
  protected readonly view = signal<'client' | 'matrix'>('client');
  protected readonly onlyEligible = signal(false);

  protected readonly selected = computed(() => this.clientId() || this.g.clients()[0]?.id || '');
  protected readonly client = computed(() => this.g.clients().find((c) => c.id === this.selected()));
  protected readonly views = computed<MatchView[]>(() =>
    this.g.matchesForClient(this.selected()).map((m) => {
      const gr = this.g.grant(m.grantId);
      return {
        m,
        title: this.g.title(m.grantId),
        status: gr ? grantStatus(gr, this.g.today) : 'closed',
        daysLeft: gr ? daysBetween(this.g.today, gr.deadline) : 0,
      };
    }),
  );
  protected readonly shown = computed(() =>
    this.onlyEligible() ? this.views().filter((v) => v.m.eligible) : this.views(),
  );
  protected readonly eligibleCount = computed(() => this.views().filter((v) => v.m.eligible).length);

  protected readonly topGrants = computed(() => {
    const counts = new Map<string, number>();
    for (const m of this.g.eligibleMatches()) counts.set(m.grantId, (counts.get(m.grantId) ?? 0) + 1);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([id]) => ({ id, title: this.g.title(id) }));
  });
  protected readonly matrix = computed(() => {
    const tops = this.topGrants();
    const all = this.g.allMatches();
    const index = new Map(all.map((m) => [m.clientId + '|' + m.grantId, m]));
    return this.g
      .clients()
      .map((client) => {
        const cells = tops.map((t) => {
          const m = index.get(client.id + '|' + t.id);
          const score = m?.score ?? 0;
          return { grantId: t.id, score, eligible: !!m?.eligible, bg: heat(score, !!m?.eligible) };
        });
        return { client, cells, best: Math.max(0, ...cells.map((c) => (c.eligible ? c.score : 0))) };
      })
      .sort((a, b) => b.best - a.best || a.client.name.localeCompare(b.client.name, 'bs'));
  });

  protected pickClient(id: string): void {
    this.clientId.set(id);
    this.view.set('client');
  }
}
