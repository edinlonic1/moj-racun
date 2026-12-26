import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore } from '../../core/data/demo-store';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { AvatarComponent, EmptyStateComponent, NoticeComponent } from '../../shared/ui/primitives';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';

@Component({
  selector: 'app-settings-audit',
  imports: [
    AvatarComponent, EmptyStateComponent, NoticeComponent,
    PaginationComponent, SearchInputComponent, SortHeaderComponent, ...I18N_PIPES,
  ],
  template: `
    <div class="mb-4"><app-notice tone="info">{{ 'settings.audit.notice' | t }}</app-notice></div>
    <section class="card">
      <div class="card-header gap-3 flex-wrap">
        <h2 class="card-title">{{ 'settings.audit.title' | t }}</h2>
        <app-search-input class="w-64 ml-auto" [placeholder]="'common.search' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" />
      </div>
      <div class="overflow-x-auto">
        <table class="table">
          <thead>
            <tr>
              <th><app-sort-header key="at" [table]="table">{{ 'settings.audit.time' | t }}</app-sort-header></th>
              <th><app-sort-header key="user" [table]="table">{{ 'settings.audit.user' | t }}</app-sort-header></th>
              <th><app-sort-header key="action" [table]="table">{{ 'settings.audit.action' | t }}</app-sort-header></th>
              <th>{{ 'settings.audit.target' | t }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of table.rows(); track r.id) {
              <tr>
                <td class="tabular whitespace-nowrap text-muted">{{ r.at | datetime }}</td>
                <td><div class="flex items-center gap-2"><app-avatar [name]="r.user" [size]="22" /> {{ r.user }}</div></td>
                <td><span class="badge badge-neutral font-mono">{{ r.action }}</span></td>
                <td class="text-muted">{{ r.target }}</td>
              </tr>
            } @empty {
              <tr><td colspan="4"><app-empty icon="history" [title]="'settings.audit.empty' | t" [message]="'settings.audit.emptyHint' | t" /></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditTab {
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);

  // Audit is office-scoped but ScopedData has no audit collection, so it is filtered here by office.
  private readonly rows = computed(() => {
    const s = this.store.state();
    const name = (id: string) => s.users.find((u) => u.id === id)?.name ?? id;
    return s.audit
      .filter((a) => a.officeId === this.session.officeId())
      .map((a) => ({ ...a, user: name(a.userId) }));
  });
  protected readonly table = createTable(this.rows, {
    search: (r) => `${r.user} ${r.action} ${r.target}`,
    sort: { at: (r) => r.at, user: (r) => r.user, action: (r) => r.action },
    pageSize: 10,
    initialSort: ['at', 'desc'],
  });
}
