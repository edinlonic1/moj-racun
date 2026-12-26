import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScopedData } from '../../../core/data/scoped-data';
import { I18N_PIPES } from '../../../core/i18n/pipes';
import { ToastService } from '../../../core/ui/ui.services';
import { IconComponent } from '../../../shared/ui/icon';
import { EmptyStateComponent } from '../../../shared/ui/primitives';
import { GrantsService } from '../grants.service';
import { MatchRingComponent } from '../ui/grant-ui';

const MIN_SCORE = 80;

@Component({
  selector: 'app-notifications-tab',
  imports: [...I18N_PIPES, RouterLink, IconComponent, EmptyStateComponent, MatchRingComponent],
  template: `
    <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <section class="card">
        <div class="card-header">
          <div><h2 class="card-title">{{ 'grants.notif.pending' | t }}</h2><p class="text-xs text-muted mt-0.5">{{ 'grants.notif.pendingHint' | t: { score: minScore } }}</p></div>
          @if (pending().length) {
            <button type="button" class="btn btn-primary btn-sm" (click)="notifyAll()"><app-icon name="send" [size]="14" />{{ 'grants.notif.notifyAll' | t: { n: pending().length } }}</button>
          }
        </div>
        <ul class="divide-y divide-line max-h-[560px] overflow-y-auto">
          @for (p of pending(); track p.clientId + p.grantId) {
            <li class="px-5 py-3 flex items-center gap-3">
              <app-match-ring [score]="p.score" [size]="38" />
              <div class="min-w-0 flex-1 text-[13px]">
                <div class="font-medium truncate">{{ p.title }}</div>
                <button type="button" class="text-xs text-muted hover:text-accent" (click)="openClient.emit(p.clientId)">{{ p.client }}</button>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" (click)="g.notifyClient(p.clientId, p.grantId)"><app-icon name="send" [size]="14" />{{ 'grants.match.notify' | t }}</button>
            </li>
          } @empty {
            <li><app-empty icon="check-check" [title]="'grants.notif.allSent' | t" /></li>
          }
        </ul>
      </section>

      <section class="card">
        <div class="card-header"><div><h2 class="card-title">{{ 'grants.notif.sent' | t }}</h2><p class="text-xs text-muted mt-0.5">{{ 'grants.notif.sentHint' | t }}</p></div></div>
        <ul class="divide-y divide-line max-h-[560px] overflow-y-auto">
          @for (n of sent(); track n.id) {
            <li class="px-5 py-3 flex items-start gap-3 text-[13px]">
              <span class="mt-0.5 inline-flex size-7 items-center justify-center rounded-lg bg-accent-soft text-accent shrink-0"><app-icon [name]="n.key === 'portal.grantSuggested' ? 'gift' : 'refresh-cw'" [size]="14" /></span>
              <div class="min-w-0 flex-1">
                <div>{{ 'notifications.' + n.key | t: n.params }}</div>
                <div class="text-xs text-subtle mt-0.5"><a [routerLink]="['/clients', n.clientId]" class="hover:text-accent">{{ clientName(n.clientId) }}</a> · {{ n.at | ago }}</div>
              </div>
              <span class="badge" [class]="n.read ? 'badge-success' : 'badge-neutral'">{{ (n.read ? 'grants.notif.read' : 'grants.notif.unread') | t }}</span>
            </li>
          } @empty {
            <li><app-empty icon="bell" [title]="'grants.notif.noneSent' | t" /></li>
          }
        </ul>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsTab {
  protected readonly g = inject(GrantsService);
  private readonly data = inject(ScopedData);
  private readonly toast = inject(ToastService);
  readonly openClient = output<string>();
  protected readonly minScore = MIN_SCORE;

  protected readonly sent = computed(() => this.g.sentNotifications().slice(0, 50));
  protected readonly pending = computed(() =>
    this.g
      .eligibleMatches()
      .filter(
        (m) => m.score >= MIN_SCORE && !this.g.suggestedTo(m.grantId, m.clientId) && !this.g.applicationFor(m.grantId, m.clientId),
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map((m) => ({
        clientId: m.clientId,
        grantId: m.grantId,
        score: m.score,
        client: this.clientName(m.clientId),
        title: this.g.title(m.grantId),
      })),
  );

  protected clientName(id: string | null): string {
    return this.data.client(id)?.name ?? '—';
  }

  protected notifyAll(): void {
    const list = this.pending();
    for (const p of list) this.g.notifyClient(p.clientId, p.grantId, true);
    this.toast.success('grants.notif.sentAll', { n: list.length });
  }
}
