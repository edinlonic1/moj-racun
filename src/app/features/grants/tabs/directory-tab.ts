import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { GrantStatus } from '../../../core/data/grant-matching';
import { I18nService } from '../../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../../core/i18n/pipes';
import { IconComponent } from '../../../shared/ui/icon';
import { EmptyStateComponent } from '../../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge';
import {
  PaginationComponent,
  SearchInputComponent,
  SortHeaderComponent,
  createTable,
} from '../../../shared/ui/table';
import { GrantRow, GrantsService } from '../grants.service';
import { CountdownComponent } from '../ui/grant-ui';

interface DirRow extends GrantRow {
  matches: number;
  best: number;
}
const CATEGORIES = [
  'employment', 'sme', 'youth', 'women', 'energy', 'digital', 'agriculture', 'equipment', 'tourism', 'export',
] as const;
const STATUSES: GrantStatus[] = ['open', 'closing_soon', 'upcoming', 'closed'];

@Component({
  selector: 'app-directory-tab',
  imports: [
    ...I18N_PIPES,
    FormsModule,
    RouterLink,
    IconComponent,
    EmptyStateComponent,
    StatusBadgeComponent,
    SearchInputComponent,
    SortHeaderComponent,
    PaginationComponent,
    CountdownComponent,
  ],
  template: `
    <div class="card p-3 flex flex-wrap items-end gap-3">
      <div class="w-64"><app-search-input [placeholder]="'grants.dir.search' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" /></div>
      <label class="block"><span class="label">{{ 'common.category' | t }}</span>
        <select class="select w-44" [ngModel]="category()" (ngModelChange)="category.set($event); table.page.set(1)">
          <option value="">{{ 'common.all' | t }}</option>
          @for (c of categories; track c) { <option [value]="c">{{ 'enums.grantCategory.' + c | t }}</option> }
        </select></label>
      <label class="block"><span class="label">{{ 'common.status' | t }}</span>
        <select class="select w-36" [ngModel]="status()" (ngModelChange)="status.set($event); table.page.set(1)">
          <option value="">{{ 'common.all' | t }}</option>
          @for (s of statuses; track s) { <option [value]="s">{{ 'status.grant.' + s | t }}</option> }
        </select></label>
      <label class="block"><span class="label">{{ 'grants.dir.institution' | t }}</span>
        <select class="select w-52" [ngModel]="institution()" (ngModelChange)="institution.set($event); table.page.set(1)">
          <option value="">{{ 'common.all' | t }}</option>
          @for (i of g.institutions(); track i) { <option [value]="i">{{ i }}</option> }
        </select></label>
      <label class="block"><span class="label">{{ 'grants.dir.area' | t }}</span>
        <select class="select w-40" [ngModel]="area()" (ngModelChange)="area.set($event); table.page.set(1)">
          <option value="">{{ 'common.all' | t }}</option>
          @for (a of g.areas(); track a) { <option [value]="a">{{ a }}</option> }
        </select></label>
      <div class="block"><span class="label">{{ 'grants.dir.amountRange' | t }}</span>
        <div class="flex items-center gap-1.5">
          <input class="input w-24" type="number" min="0" [placeholder]="'common.from' | t" [attr.aria-label]="'common.from' | t" [ngModel]="minAmount()" (ngModelChange)="minAmount.set($event); table.page.set(1)" />
          <span class="text-subtle">–</span>
          <input class="input w-24" type="number" min="0" [placeholder]="'common.to' | t" [attr.aria-label]="'common.to' | t" [ngModel]="maxAmount()" (ngModelChange)="maxAmount.set($event); table.page.set(1)" />
        </div></div>
      <label class="block"><span class="label">{{ 'grants.dir.sortBy' | t }}</span>
        <select class="select w-40" [ngModel]="table.sortKey()" (ngModelChange)="setSort($event)">
          <option value="deadline">{{ 'grants.dir.sort.deadline' | t }}</option>
          <option value="amount">{{ 'grants.dir.sort.amount' | t }}</option>
          <option value="match">{{ 'grants.dir.sort.match' | t }}</option>
          <option value="title">{{ 'common.name' | t }}</option>
        </select></label>
      <div class="ml-auto flex items-center gap-1">
        <button type="button" class="btn-icon" [class.bg-surface-3]="view() === 'cards'" [attr.aria-label]="'grants.dir.cards' | t" [attr.aria-pressed]="view() === 'cards'" (click)="view.set('cards')"><app-icon name="layout-grid" /></button>
        <button type="button" class="btn-icon" [class.bg-surface-3]="view() === 'table'" [attr.aria-label]="'grants.dir.table' | t" [attr.aria-pressed]="view() === 'table'" (click)="view.set('table')"><app-icon name="list" /></button>
      </div>
    </div>

    @if (table.total() === 0) {
      <div class="card mt-4"><app-empty icon="gift" [title]="'common.noResults' | t" /></div>
    } @else if (view() === 'cards') {
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 mt-4">
        @for (r of table.rows(); track r.grant.id) {
          <article class="card p-4 flex flex-col gap-3 hover:border-line-strong transition-colors">
            <div class="flex items-start justify-between gap-2">
              <span class="badge badge-accent">{{ 'enums.grantCategory.' + r.grant.category | t }}</span>
              <div class="flex items-center gap-1.5">
                @if (r.isNew) { <span class="badge badge-info">{{ 'grants.dir.new' | t }}</span> }
                <app-status domain="grant" [value]="r.status" />
              </div>
            </div>
            <div class="min-w-0">
              <a [routerLink]="['/grants', r.grant.id]" class="text-[14px] font-semibold text-fg hover:text-accent leading-snug block">{{ r.grant.title | lt }}</a>
              <p class="text-xs text-subtle mt-1 truncate">{{ r.grant.institution }} · {{ r.grant.area | lt }}</p>
            </div>
            <p class="text-[12.5px] text-muted line-clamp-2">{{ r.grant.summary | lt }}</p>
            <div class="mt-auto grid grid-cols-2 gap-2 text-xs">
              <div><div class="text-subtle">{{ 'grants.amount' | t }}</div><div class="font-semibold tabular text-fg">{{ r.grant.amountMin | money: 'BAM' : true }} – {{ r.grant.amountMax | money: 'BAM' : true }}</div></div>
              <div><div class="text-subtle">{{ 'grants.deadline' | t }}</div><div class="font-semibold tabular text-fg">{{ r.grant.deadline | date }}</div><app-countdown [days]="r.daysLeft" [status]="r.status" /></div>
            </div>
            <div class="flex items-center justify-between border-t border-line pt-3">
              <span class="text-xs text-muted inline-flex items-center gap-1.5"><app-icon name="target" [size]="14" />{{ 'grants.dir.matchedClients' | t: { n: r.matches } }}</span>
              <a class="btn btn-secondary btn-sm" [routerLink]="['/grants', r.grant.id]">{{ 'common.details' | t }}</a>
            </div>
          </article>
        }
      </div>
      <div class="card mt-3">
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>
    } @else {
      <div class="card mt-4 overflow-x-auto">
        <table class="table">
          <thead><tr>
            <th><app-sort-header key="title" [table]="table">{{ 'common.name' | t }}</app-sort-header></th>
            <th>{{ 'common.category' | t }}</th>
            <th class="num"><app-sort-header key="amount" [table]="table">{{ 'grants.amount' | t }}</app-sort-header></th>
            <th><app-sort-header key="deadline" [table]="table">{{ 'grants.deadline' | t }}</app-sort-header></th>
            <th>{{ 'common.status' | t }}</th>
            <th class="num"><app-sort-header key="match" [table]="table">{{ 'grants.dir.matches' | t }}</app-sort-header></th>
          </tr></thead>
          <tbody>
            @for (r of table.rows(); track r.grant.id) {
              <tr>
                <td class="max-w-sm"><a [routerLink]="['/grants', r.grant.id]" class="font-medium text-fg hover:text-accent">{{ r.grant.title | lt }}</a>
                  <div class="text-xs text-subtle truncate">{{ r.grant.institution }}</div></td>
                <td>{{ 'enums.grantCategory.' + r.grant.category | t }}</td>
                <td class="num">{{ r.grant.amountMax | money }}</td>
                <td><span class="tabular">{{ r.grant.deadline | date }}</span><br /><app-countdown [days]="r.daysLeft" [status]="r.status" /></td>
                <td><app-status domain="grant" [value]="r.status" /></td>
                <td class="num">{{ r.matches }}</td>
              </tr>
            }
          </tbody>
        </table>
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DirectoryTab {
  protected readonly g = inject(GrantsService);
  private readonly i18n = inject(I18nService);
  protected readonly categories = CATEGORIES;
  protected readonly statuses = STATUSES;
  protected readonly view = signal<'cards' | 'table'>('cards');
  protected readonly category = signal('');
  protected readonly status = signal('');
  protected readonly institution = signal('');
  protected readonly area = signal('');
  protected readonly minAmount = signal<number | null>(null);
  protected readonly maxAmount = signal<number | null>(null);

  private readonly base = computed<DirRow[]>(() => {
    const elig = this.g.eligibleMatches();
    return this.g.rows().map((r) => {
      const ms = elig.filter((m) => m.grantId === r.grant.id);
      return { ...r, matches: ms.length, best: Math.max(0, ...ms.map((m) => m.score)) };
    });
  });
  private readonly filtered = computed(() => {
    const min = this.minAmount();
    const max = this.maxAmount();
    return this.base().filter(
      (r) =>
        (!this.category() || r.grant.category === this.category()) &&
        (!this.status() || r.status === this.status()) &&
        (!this.institution() || r.grant.institution === this.institution()) &&
        (!this.area() || this.i18n.text(r.grant.area) === this.area()) &&
        (min === null || min === undefined || r.grant.amountMax >= min * 100) &&
        (max === null || max === undefined || r.grant.amountMin <= max * 100),
    );
  });
  protected readonly table = createTable(this.filtered, {
    search: (r) => `${r.grant.title.bs} ${r.grant.title.en} ${r.grant.institution} ${r.grant.summary.bs} ${r.grant.summary.en}`,
    sort: {
      deadline: (r) => (r.status === 'closed' ? '9' : '0') + r.grant.deadline,
      amount: (r) => r.grant.amountMax,
      match: (r) => r.matches * 1000 + r.best,
      title: (r) => this.i18n.text(r.grant.title),
    },
    pageSize: 9,
    initialSort: ['deadline', 'asc'],
  });

  protected setSort(key: string): void {
    this.table.sortKey.set(key);
    this.table.sortDir.set(key === 'amount' || key === 'match' ? 'desc' : 'asc');
  }
}
