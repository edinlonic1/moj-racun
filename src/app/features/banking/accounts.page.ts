import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { today } from '../../core/data/dates';
import { BankAccount } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { EmptyStateComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { IconComponent } from '../../shared/ui/icon';
import { WorkContext } from '../accounting/work-context';
import { WorkFilterComponent } from '../accounting/work-filter';
import { accountBalance, sparkPoints, weeklyBalances } from './banking.logic';

@Component({
  selector: 'app-bank-accounts-page',
  imports: [...I18N_PIPES, RouterLink, PageHeaderComponent, EmptyStateComponent, IconComponent, WorkFilterComponent],
  template: `
    <div class="page">
      <app-page-header [title]="'banking.accounts.title' | t" [subtitle]="'banking.accounts.subtitle' | t" />
      <div class="card mb-4"><div class="card-body pt-4"><app-work-filter [allowAll]="true" [showPeriod]="false" /></div></div>

      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        @for (c of cards(); track c.a.id) {
          <div class="card p-5 flex flex-col gap-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="flex items-center gap-2 text-[13px] font-semibold"><app-icon name="landmark" [size]="16" class="text-accent" />{{ c.a.bank }}</div>
                <div class="text-xs text-muted truncate mt-0.5">{{ c.client }}</div>
              </div>
              <span class="badge badge-neutral">{{ c.a.currency }}</span>
            </div>
            <div class="tabular text-xs text-muted">{{ c.a.iban }}</div>
            <div class="flex items-end justify-between gap-3">
              <div>
                <div class="text-[11px] uppercase tracking-wide text-subtle">{{ 'banking.accounts.balance' | t }}</div>
                <div class="text-[24px] font-semibold tabular tracking-tight" [class.text-danger]="c.balance < 0">{{ c.balance | money: c.a.currency }}</div>
              </div>
              <svg width="120" height="40" viewBox="0 0 120 40" class="text-accent shrink-0" role="img" [attr.aria-label]="'banking.accounts.trend' | t">
                <polyline [attr.points]="c.spark" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
              </svg>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-xs">
              @if (c.a.connectorId) {
                <span class="badge badge-info"><app-icon name="plug-zap" [size]="12" />{{ 'banking.accounts.viaApi' | t: { bank: c.short } }}</span>
                <span class="text-muted">{{ 'banking.accounts.lastSync' | t }}: {{ c.lastSync ? (c.lastSync | datetime) : '—' }}</span>
              } @else {
                <span class="badge badge-neutral">{{ 'banking.accounts.manual' | t }}</span>
              }
            </div>
            <div class="flex items-center justify-between border-t border-line pt-3 mt-auto text-[13px]">
              <a class="text-accent hover:underline" routerLink="/banking/transactions" (click)="pick(c.a)">{{ 'banking.accounts.transactions' | t }} ({{ c.count }})</a>
              <a class="text-accent hover:underline" routerLink="/banking/reconciliation" (click)="pick(c.a)">
                {{ 'banking.accounts.reconcile' | t }}
                @if (c.unmatched) {
                  <span class="badge badge-warning ml-1">{{ c.unmatched }}</span>
                }
              </a>
            </div>
          </div>
        }
      </div>
      @if (cards().length === 0) {
        <div class="card"><app-empty icon="landmark" [title]="'common.noData' | t" /></div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BankAccountsPage {
  private readonly data = inject(ScopedData);
  private readonly ctx = inject(WorkContext);

  protected readonly cards = computed(() => {
    const cid = this.ctx.listClient();
    const txs = this.data.bankTransactions();
    const t = today();
    return this.data
      .bankAccounts()
      .filter((a) => cid === 'all' || a.clientId === cid)
      .map((a) => {
        const own = txs.filter((x) => x.bankAccountId === a.id);
        return {
          a,
          client: this.data.client(a.clientId)?.name ?? '',
          short: a.bank.split(' ')[0],
          balance: accountBalance(a, own),
          spark: sparkPoints(weeklyBalances(a, own, t), 120, 40),
          count: own.length,
          unmatched: own.filter((x) => x.status === 'unmatched').length,
          lastSync: this.data.integrations().find((i) => i.connectorId === a.connectorId)?.lastSyncAt ?? null,
        };
      });
  });

  protected pick(a: BankAccount): void {
    this.ctx.selected.set(a.clientId);
  }
}
