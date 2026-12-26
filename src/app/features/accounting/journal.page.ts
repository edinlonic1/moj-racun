import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { JournalEntry, JournalStatus } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { DrawerComponent, EmptyStateComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import {
  PaginationComponent,
  SearchInputComponent,
  SortHeaderComponent,
  createTable,
} from '../../shared/ui/table';
import { AccountingService, EntryInput } from './accounting.service';
import { canReverse, lineTotals } from './accounting.logic';
import { JournalEditorComponent } from './journal-editor';
import { sourceLink } from './source-link';
import { WorkContext } from './work-context';
import { WorkFilterComponent } from './work-filter';

type SourceType = JournalEntry['source']['type'];
const SOURCES: SourceType[] = ['manual', 'invoice', 'bank', 'payroll', 'document', 'depreciation', 'opening'];

@Component({
  selector: 'app-journal-page',
  imports: [
    ...I18N_PIPES,
    RouterLink,
    PageHeaderComponent,
    EmptyStateComponent,
    DrawerComponent,
    IconComponent,
    StatusBadgeComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    WorkFilterComponent,
    JournalEditorComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'accounting.journal.title' | t" [subtitle]="'accounting.journal.subtitle' | t">
        <button type="button" class="btn btn-primary" (click)="newEntry()">
          <app-icon name="plus" [size]="15" />{{ 'accounting.journal.newEntry' | t }}
        </button>
      </app-page-header>

      <div class="card mb-4">
        <div class="card-body pt-4 flex flex-wrap items-end gap-3">
          <app-work-filter [allowAll]="true" />
          <div>
            <label class="label" for="j-status">{{ 'common.status' | t }}</label>
            <select id="j-status" class="select" (change)="status.set(val($event))">
              <option value="">{{ 'common.all' | t }}</option>
              @for (s of statuses; track s) {
                <option [value]="s">{{ 'status.journal.' + s | t }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="j-src">{{ 'accounting.journal.source' | t }}</label>
            <select id="j-src" class="select" (change)="source.set(val($event))">
              <option value="">{{ 'common.all' | t }}</option>
              @for (s of sources; track s) {
                <option [value]="s">{{ 'accounting.source.' + s | t }}</option>
              }
            </select>
          </div>
          <div class="min-w-56 flex-1 max-w-xs">
            <label class="label">{{ 'common.search' | t }}</label>
            <app-search-input [placeholder]="'accounting.journal.searchPh' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" />
          </div>
        </div>
      </div>

      <div class="card">
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr>
                <th><app-sort-header key="number" [table]="table">{{ 'accounting.entryNo' | t }}</app-sort-header></th>
                <th><app-sort-header key="date" [table]="table">{{ 'common.date' | t }}</app-sort-header></th>
                @if (ctx.listClient() === 'all') {
                  <th>{{ 'common.client' | t }}</th>
                }
                <th>{{ 'common.description' | t }}</th>
                <th>{{ 'accounting.journal.source' | t }}</th>
                <th>{{ 'common.status' | t }}</th>
                <th class="num"><app-sort-header key="total" [table]="table">{{ 'common.total' | t }}</app-sort-header></th>
              </tr>
            </thead>
            <tbody>
              @for (e of table.rows(); track e.id) {
                <tr class="cursor-pointer" tabindex="0" (click)="open(e.id)" (keydown.enter)="open(e.id)">
                  <td class="tabular font-medium whitespace-nowrap">{{ e.number }}</td>
                  <td class="tabular whitespace-nowrap">{{ e.date | date }}</td>
                  @if (ctx.listClient() === 'all') {
                    <td class="max-w-44 truncate">{{ clientName(e.clientId) }}</td>
                  }
                  <td class="max-w-96 truncate" [title]="e.description">{{ e.description }}</td>
                  <td><span class="badge badge-neutral">{{ 'accounting.source.' + e.source.type | t }}</span></td>
                  <td><app-status domain="journal" [value]="e.status" /></td>
                  <td class="num">{{ total(e) | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (table.total() === 0) {
          <app-empty icon="book-open" [title]="'common.noResults' | t" />
        }
        <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
      </div>

      <app-drawer
        [open]="!!selected()"
        (openChange)="close()"
        [width]="680"
        [title]="selected()?.number ?? ''"
        [subtitle]="selected()?.description ?? ''"
      >
        @if (selected(); as e) {
          <div class="space-y-5">
            <div class="grid grid-cols-2 gap-3 text-[13px]">
              <div><div class="label">{{ 'common.client' | t }}</div>{{ clientName(e.clientId) }}</div>
              <div><div class="label">{{ 'common.date' | t }}</div><span class="tabular">{{ e.date | date }}</span></div>
              <div><div class="label">{{ 'common.status' | t }}</div><app-status domain="journal" [value]="e.status" /></div>
              <div>
                <div class="label">{{ 'accounting.journal.source' | t }}</div>
                @if (link(e); as l) {
                  <a class="text-accent hover:underline" [routerLink]="l.url" [queryParams]="l.query">{{ 'accounting.source.' + e.source.type | t }} →</a>
                } @else {
                  {{ 'accounting.source.' + e.source.type | t }}
                }
              </div>
            </div>

            <div class="border border-line rounded-lg overflow-hidden">
              <table class="table">
                <thead>
                  <tr>
                    <th>{{ 'accounting.account' | t }}</th>
                    <th class="num">{{ 'common.debit' | t }}</th>
                    <th class="num">{{ 'common.credit' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of e.lines; track $index) {
                    <tr>
                      <td>
                        <div><span class="tabular font-medium">{{ l.accountCode }}</span> {{ accountName(l.accountCode) }}</div>
                        @if (l.description) {
                          <div class="text-xs text-muted">{{ l.description }}</div>
                        }
                      </td>
                      <td class="num">{{ l.debit ? (l.debit | money) : '' }}</td>
                      <td class="num">{{ l.credit ? (l.credit | money) : '' }}</td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="font-semibold bg-surface-2">
                    <td>{{ 'common.total' | t }}</td>
                    <td class="num">{{ sums().debit | money }}</td>
                    <td class="num">{{ sums().credit | money }}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div>
              <div class="text-[13px] font-semibold mb-2">{{ 'accounting.journal.history' | t }}</div>
              <ol class="space-y-2 text-[13px] border-l border-line pl-4">
                <li>
                  <span class="text-muted tabular">{{ e.createdAt | datetime }}</span> –
                  {{ 'accounting.journal.createdBy' | t: { name: author(e.createdBy) } }}
                </li>
                @if (e.postedAt) {
                  <li><span class="text-muted tabular">{{ e.postedAt | datetime }}</span> – {{ 'accounting.journal.postedEvt' | t }}</li>
                }
                @if (e.reversedById) {
                  <li>
                    {{ 'accounting.journal.reversedBy' | t }}
                    <a class="text-accent hover:underline" routerLink="/accounting/journal" [queryParams]="{ open: e.reversedById }">{{ numberOf(e.reversedById) }}</a>
                  </li>
                }
                @if (e.reversalOfId) {
                  <li>
                    {{ 'accounting.journal.reversalOf' | t }}
                    <a class="text-accent hover:underline" routerLink="/accounting/journal" [queryParams]="{ open: e.reversalOfId }">{{ numberOf(e.reversalOfId) }}</a>
                  </li>
                }
              </ol>
            </div>
          </div>
        }
        <div footer class="contents">
          @if (selected(); as e) {
            @if (!ownsEntry(e) && (e.status === 'draft' || canRev(e))) {
              <span class="text-[12px] text-muted mr-auto self-center">{{ 'accounting.journal.managedBySource' | t }}</span>
            }
            @if (e.status === 'draft') {
              @if (ownsEntry(e)) {
                <button type="button" class="btn btn-ghost text-danger" (click)="deleteDraft(e)"><app-icon name="trash-2" [size]="15" />{{ 'common.delete' | t }}</button>
              }
              <button type="button" class="btn btn-secondary" (click)="edit(e)"><app-icon name="pencil" [size]="15" />{{ 'common.edit' | t }}</button>
              @if (session.allowed('journal.post')) {
                <button type="button" class="btn btn-primary" (click)="post(e)"><app-icon name="check" [size]="15" />{{ 'accounting.journal.post' | t }}</button>
              }
            } @else if (canRev(e) && ownsEntry(e) && session.allowed('journal.reverse')) {
              <button type="button" class="btn btn-secondary" (click)="correct(e)"><app-icon name="pencil" [size]="15" />{{ 'accounting.journal.correct' | t }}</button>
              <button type="button" class="btn btn-danger" (click)="reverse(e)"><app-icon name="rotate-ccw" [size]="15" />{{ 'accounting.journal.reverse' | t }}</button>
            }
          }
        </div>
      </app-drawer>

      <app-journal-editor [(open)]="editorOpen" [draft]="draft()" [defaultClientId]="ctx.single()" (saved)="open($event.id)" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JournalPage {
  protected readonly ctx = inject(WorkContext);
  protected readonly session = inject(SessionService);
  private readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);
  private readonly svc = inject(AccountingService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly openId = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('open'))),
    { initialValue: null },
  );

  protected readonly statuses: JournalStatus[] = ['draft', 'posted', 'reversed'];
  protected readonly sources = SOURCES;
  protected readonly status = signal('');
  protected readonly source = signal('');
  protected readonly editorOpen = signal(false);
  protected readonly draft = signal<EntryInput | null>(null);

  private readonly rows = computed(() => {
    const { from, to } = this.ctx.period();
    const cid = this.ctx.listClient();
    const st = this.status();
    const src = this.source();
    return this.data
      .journalEntries()
      .filter(
        (e) =>
          (cid === 'all' || e.clientId === cid) &&
          // drafts are always shown so unposted document entries are never hidden by the period
          (e.status === 'draft' || (e.date >= from && e.date <= to)) &&
          (!st || e.status === st) &&
          (!src || e.source.type === src),
      );
  });
  protected readonly table = createTable(this.rows, {
    search: (e) => `${e.number} ${e.description}`,
    sort: { number: (e) => e.number, date: (e) => e.date, total: (e) => lineTotals(e.lines).debit },
    initialSort: ['date', 'desc'],
    pageSize: 15,
  });
  protected readonly selected = computed(
    () => this.data.journalEntries().find((e) => e.id === this.openId()) ?? null,
  );
  protected readonly sums = computed(() => lineTotals(this.selected()?.lines ?? []));

  protected val(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }
  protected total(e: JournalEntry): number {
    return lineTotals(e.lines).debit;
  }
  protected clientName(id: string): string {
    return this.data.client(id)?.name ?? '—';
  }
  protected accountName(code: string): string {
    const a = this.data.accounts().find((x) => x.code === code);
    return a ? this.i18n.text(a.name) : '';
  }
  protected author(id: string): string {
    return this.data.employee(id)?.name ?? id;
  }
  protected numberOf(id: string): string {
    return this.data.journalEntries().find((e) => e.id === id)?.number ?? id;
  }
  protected link(e: JournalEntry) {
    return sourceLink(e.source, this.data.invoices());
  }
  protected canRev = canReverse;
  /** Entries generated by another module (invoice, bank, payroll …) are reversed there, so the source record stays consistent. */
  protected ownsEntry(e: JournalEntry): boolean {
    return e.source.type === 'manual' || e.source.type === 'opening';
  }

  protected open(id: string): void {
    this.router.navigate([], { queryParams: { open: id }, queryParamsHandling: 'merge' });
  }
  protected close(): void {
    this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge' });
  }

  protected newEntry(): void {
    this.draft.set(null);
    this.editorOpen.set(true);
  }
  protected edit(e: JournalEntry): void {
    this.draft.set({ id: e.id, clientId: e.clientId, date: e.date, description: e.description, lines: e.lines, source: e.source });
    this.editorOpen.set(true);
  }

  protected async post(e: JournalEntry): Promise<void> {
    const errs = this.svc.validate(e.lines);
    if (errs.length) {
      this.toast.error('accounting.err.' + errs[0]);
      return;
    }
    const ok = await this.confirm.ask({
      titleKey: 'accounting.journal.post',
      messageKey: 'accounting.journal.confirmPost',
      params: { number: e.number },
      confirmKey: 'accounting.journal.post',
    });
    if (!ok) return;
    const left = this.svc.post(e.id);
    if (left.length) this.toast.error('accounting.err.' + left[0]);
    else this.toast.success('accounting.journal.posted', { number: e.number });
  }

  protected async deleteDraft(e: JournalEntry): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'accounting.journal.deleteDraft',
      messageKey: 'accounting.journal.confirmDelete',
      params: { number: e.number },
      confirmKey: 'common.delete',
      danger: true,
    });
    if (!ok) return;
    this.svc.deleteDraft(e.id);
    this.close();
    this.toast.success('common.deleted');
  }

  protected async reverse(e: JournalEntry): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'accounting.journal.reverse',
      messageKey: 'accounting.journal.confirmReverse',
      params: { number: e.number },
      confirmKey: 'accounting.journal.reverse',
      danger: true,
    });
    if (!ok) return;
    const rev = this.svc.reverse(e.id);
    if (rev) {
      this.toast.success('accounting.journal.reversed', { number: rev.number });
      this.open(rev.id);
    }
  }

  protected async correct(e: JournalEntry): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'accounting.journal.correct',
      messageKey: 'accounting.journal.confirmCorrect',
      params: { number: e.number },
      confirmKey: 'accounting.journal.correct',
    });
    if (!ok) return;
    const rev = this.svc.reverse(e.id);
    if (!rev) return;
    this.toast.success('accounting.journal.reversed', { number: rev.number });
    this.draft.set({
      clientId: e.clientId,
      date: e.date,
      description: e.description,
      lines: e.lines.map((l) => ({ ...l })),
      source: e.source,
    });
    this.editorOpen.set(true);
  }
}
