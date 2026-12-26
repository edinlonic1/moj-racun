import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { I18nService } from '../../core/i18n/i18n.service';
import { CHARTS } from '../../shared/charts/charts';
import { KpiComponent, NoticeComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { ApplicationsTab } from './tabs/applications-tab';
import { DirectoryTab } from './tabs/directory-tab';
import { MatchingTab } from './tabs/matching-tab';
import { NotificationsTab } from './tabs/notifications-tab';
import { APPLICATION_STATUSES, GrantsService } from './grants.service';

type Tab = 'directory' | 'matching' | 'applications' | 'notifications';
const TABS: Tab[] = ['directory', 'matching', 'applications', 'notifications'];

@Component({
  selector: 'app-grants-page',
  imports: [
    ...I18N_PIPES,
    ...CHARTS,
    KpiComponent,
    NoticeComponent,
    PageHeaderComponent,
    DirectoryTab,
    MatchingTab,
    ApplicationsTab,
    NotificationsTab,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'grants.title' | t" [subtitle]="'grants.subtitle' | t">
        <span class="badge badge-accent">MojPoticaj</span>
      </app-page-header>
      <app-notice tone="warning"
        ><strong>{{ 'grants.fictionalTitle' | t }}</strong> {{ 'grants.fictionalNotice' | t }}</app-notice
      >

      <div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mt-4">
        <app-kpi icon="gift" [label]="'grants.kpi.total' | t" [value]="g.rows().length" />
        <app-kpi icon="sparkles" tone="info" [label]="'grants.kpi.new' | t" [value]="newCount()" [hint]="'grants.kpi.newHint' | t" />
        <app-kpi icon="alarm-clock" tone="warning" [label]="'grants.kpi.closing' | t" [value]="closingCount()" [hint]="'grants.kpi.closingHint' | t" />
        <app-kpi icon="target" tone="success" [label]="'grants.kpi.matched' | t" [value]="g.eligibleMatches().length" [hint]="'grants.kpi.matchedHint' | t: { n: matchedGrants() }" />
        <app-kpi icon="file-text" tone="accent" [label]="'grants.kpi.applications' | t" [value]="g.inProgress().length" />
        <app-kpi icon="hand-coins" tone="success" [label]="'grants.kpi.funding' | t" [value]="g.potentialFunding() | money: 'BAM' : true" [hint]="'grants.kpi.fundingHint' | t" />
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
        <section class="card">
          <div class="card-header"><h2 class="card-title">{{ 'grants.chart.byCategory' | t }}</h2></div>
          <div class="card-body">
            <app-donut-chart [items]="byCategory()" [ariaLabel]="'grants.chart.byCategory' | t" />
          </div>
        </section>
        <section class="card">
          <div class="card-header"><h2 class="card-title">{{ 'grants.chart.pipeline' | t }}</h2></div>
          <div class="card-body">
            <app-rank-bars [items]="pipeline()" [slot]="1" />
          </div>
        </section>
      </div>

      <div class="tabs mt-6" role="tablist">
        @for (t of tabs; track t) {
          <button type="button" role="tab" class="tab" [class.active]="tab() === t"
            [attr.aria-selected]="tab() === t" (click)="tab.set(t)">
            {{ 'grants.tab.' + t | t }}
          </button>
        }
      </div>

      <div class="mt-4">
        @switch (tab()) {
          @case ('directory') { <app-directory-tab /> }
          @case ('matching') { <app-matching-tab [(clientId)]="clientId" /> }
          @case ('applications') { <app-applications-tab /> }
          @case ('notifications') { <app-notifications-tab (openClient)="openMatching($event)" /> }
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrantsPage {
  protected readonly g = inject(GrantsService);
  private readonly i18n = inject(I18nService);
  private readonly qp = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('directory');
  protected readonly clientId = signal('');

  protected readonly newCount = computed(() => this.g.rows().filter((r) => r.isNew).length);
  protected readonly closingCount = computed(
    () => this.g.rows().filter((r) => r.status === 'closing_soon').length,
  );
  protected readonly matchedGrants = computed(
    () => new Set(this.g.eligibleMatches().map((m) => m.grantId)).size,
  );
  protected readonly byCategory = computed(() => {
    const counts = new Map<string, number>();
    for (const r of this.g.rows()) counts.set(r.grant.category, (counts.get(r.grant.category) ?? 0) + 1);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([cat, value]) => ({ label: this.i18n.t('enums.grantCategory.' + cat), value }));
  });
  protected readonly pipeline = computed(() =>
    APPLICATION_STATUSES.map((s) => ({
      label: this.i18n.t('status.application.' + s),
      value: this.g.applications().filter((a) => a.status === s).length,
    })),
  );

  constructor() {
    effect(() => {
      const q = this.qp();
      const client = q?.get('client');
      const tab = q?.get('tab') as Tab | null;
      if (client) {
        this.clientId.set(client);
        this.tab.set('matching');
      } else if (tab && TABS.includes(tab)) this.tab.set(tab);
    });
  }

  protected openMatching(clientId: string): void {
    this.clientId.set(clientId);
    this.tab.set('matching');
  }
}
