import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { daysBetween } from '../../core/data/dates';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { AvatarComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PortalService } from './portal.service';
import { UploadSheet } from './upload-sheet';

@Component({
  selector: 'app-portal-home',
  imports: [...I18N_PIPES, RouterLink, IconComponent, AvatarComponent, StatusBadgeComponent, UploadSheet],
  template: `
    <div class="space-y-5">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">{{ 'portal.home.greeting' | t: { name: firstName() } }}</h1>
        <p class="text-[13.5px] text-muted mt-1">{{ 'portal.home.subtitle' | t: { company: p.client()?.name } }}</p>
      </div>

      @if (p.openRequests().length) {
        <section aria-labelledby="ph-req">
          <h2 id="ph-req" class="text-sm font-semibold mb-2 flex items-center gap-2">{{ 'portal.home.needsYou' | t }}
            <span class="badge badge-warning">{{ p.openRequests().length }}</span></h2>
          <div class="space-y-2.5">
            @for (r of p.openRequests(); track r.id) {
              <div class="rounded-2xl border border-warning/40 bg-warning-soft p-4 flex items-center gap-3">
                <span class="size-10 rounded-xl bg-surface text-warning inline-flex items-center justify-center shrink-0"><app-icon name="file-up" [size]="20" /></span>
                <div class="flex-1 min-w-0">
                  <div class="text-[14px] font-semibold truncate">{{ r.title }}</div>
                  <div class="text-xs text-muted">{{ 'portal.requests.due' | t: { date: (r.dueDate | date) } }}</div>
                </div>
                <button type="button" class="btn btn-primary h-10" (click)="upload(r.id, r.title)"><app-icon name="upload" /> {{ 'portal.requests.upload' | t }}</button>
              </div>
            }
          </div>
        </section>
      }

      @if (p.canSeeFinance()) {
        <section class="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="snapshot">
          <a routerLink="/portal/reports" class="card rounded-2xl p-4 block">
            <div class="text-xs text-muted">{{ 'portal.home.revenue' | t: { year: p.year } }}</div>
            <div class="text-xl font-semibold tabular mt-1">{{ p.pnl().revenue | money: 'BAM' : true }}</div>
          </a>
          <a routerLink="/portal/reports" class="card rounded-2xl p-4 block">
            <div class="text-xs text-muted">{{ 'portal.home.expenses' | t: { year: p.year } }}</div>
            <div class="text-xl font-semibold tabular mt-1">{{ p.pnl().expenses | money: 'BAM' : true }}</div>
          </a>
          <a routerLink="/portal/invoices" class="card rounded-2xl p-4 block">
            <div class="text-xs text-muted">{{ 'portal.home.openInvoices' | t }}</div>
            <div class="text-xl font-semibold tabular mt-1">{{ p.openInvoiceCount() }}</div>
            <div class="text-xs text-subtle tabular">{{ p.receivables() | money: 'BAM' : true }}</div>
          </a>
          <div class="card rounded-2xl p-4">
            <div class="text-xs text-muted">{{ 'portal.home.bank' | t }}</div>
            <div class="text-xl font-semibold tabular mt-1">{{ p.bankBalance() | money: 'BAM' : true }}</div>
          </div>
        </section>
      } @else {
        <div class="card rounded-2xl p-4 flex items-center gap-3 text-[13px] text-muted">
          <app-icon name="lock" [size]="18" /> {{ 'portal.home.financeLocked' | t }}
        </div>
      }

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section class="card rounded-2xl">
          <div class="card-header"><h2 class="card-title">{{ 'portal.home.deadlines' | t }}</h2></div>
          <ul>
            @for (d of p.deadlines(); track d.id) {
              <li class="flex items-center gap-3 px-4 py-3 border-b border-line last:border-0">
                <span class="size-9 rounded-lg bg-surface-3 inline-flex items-center justify-center text-subtle"><app-icon name="calendar-clock" [size]="17" /></span>
                <div class="flex-1 min-w-0">
                  <div class="text-[13px] font-medium truncate">{{ 'enums.obligation.' + d.type | t }}</div>
                  <div class="text-xs text-muted">{{ d.dueDate | date }} · {{ dayText(d.dueDate) }}</div>
                </div>
                <app-status domain="deadline" [value]="d.dueDate < p.today ? 'overdue' : d.status" />
              </li>
            } @empty { <li class="px-4 py-6 text-center text-[13px] text-muted">{{ 'portal.home.noDeadlines' | t }}</li> }
          </ul>
        </section>

        <section class="card rounded-2xl">
          <div class="card-header"><h2 class="card-title">{{ 'portal.home.updates' | t }}</h2></div>
          <ul>
            @for (n of notifications(); track n.id) {
              <li>
                <button type="button" class="w-full flex gap-3 px-4 py-3 text-left hover:bg-surface-2 border-b border-line last:border-0 cursor-pointer" (click)="openNotification(n.id, n.link)">
                  <span class="mt-1.5 size-2 rounded-full shrink-0" [class]="n.read ? 'bg-transparent' : 'bg-accent'"></span>
                  <span class="flex-1 min-w-0"><span class="block text-[13px]">{{ 'notifications.' + n.key | t: n.params }}</span><span class="block text-[11px] text-subtle mt-0.5">{{ n.at | ago }}</span></span>
                </button>
              </li>
            } @empty { <li class="px-4 py-6 text-center text-[13px] text-muted">{{ 'shell.noNotifications' | t }}</li> }
          </ul>
        </section>

        @if (session.hasFeature('grants')) {
        <section class="card rounded-2xl">
          <div class="card-header"><h2 class="card-title"><app-icon name="gift" [size]="15" class="inline -mt-0.5" /> {{ 'portal.home.opportunities' | t }}</h2>
            <a routerLink="/portal/grants" class="text-xs text-accent font-medium">{{ 'common.viewAll' | t }}</a></div>
          <ul>
            @for (m of p.matches().slice(0, 3); track m.grantId) {
              <li class="flex items-center gap-3 px-4 py-3 border-b border-line last:border-0">
                <span class="size-10 rounded-full bg-success-soft text-success inline-flex items-center justify-center text-[12px] font-bold shrink-0 tabular">{{ m.score }}%</span>
                <div class="flex-1 min-w-0"><div class="text-[13px] font-medium truncate">{{ grantTitle(m.grantId) | lt }}</div><div class="text-xs text-muted">{{ grantInstitution(m.grantId) }}</div></div>
              </li>
            } @empty { <li class="px-4 py-6 text-center text-[13px] text-muted">{{ 'portal.grants.none' | t }}</li> }
          </ul>
          @if (applications().length) {
            <div class="px-4 py-3 border-t border-line text-xs text-muted flex flex-wrap gap-2 items-center">
              {{ 'portal.home.yourApplications' | t }}:
              @for (a of applications(); track a.id) { <app-status domain="application" [value]="a.status" /> }
            </div>
          }
        </section>
        }

        <section class="card rounded-2xl">
          <div class="card-header"><h2 class="card-title">{{ 'portal.home.accountant' | t }}</h2></div>
          @if (p.accountant(); as a) {
            <div class="card-body flex items-center gap-4">
              <app-avatar [name]="a.name" [color]="a.color" [size]="52" />
              <div class="flex-1 min-w-0">
                <div class="font-semibold">{{ a.name }}</div>
                <div class="text-xs text-muted">{{ a.title }}</div>
                <div class="text-[13px] mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                  <a class="inline-flex items-center gap-1 text-accent" [href]="'mailto:' + a.email"><app-icon name="mail" [size]="13" />{{ a.email }}</a>
                  <a class="inline-flex items-center gap-1 text-accent" [href]="'tel:' + a.phone"><app-icon name="phone" [size]="13" />{{ a.phone }}</a>
                </div>
              </div>
            </div>
            <div class="px-4 pb-4"><a routerLink="/portal/messages" class="btn btn-secondary w-full h-10"><app-icon name="messages-square" /> {{ 'portal.home.writeMessage' | t }}</a></div>
          }
        </section>
      </div>
    </div>
    <app-upload-sheet [(open)]="sheetOpen" [title]="sheetTitle()" [requestId]="sheetRequest()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalHomePage {
  protected readonly p = inject(PortalService);
  protected readonly session = inject(SessionService);
  private readonly data = inject(ScopedData);
  private readonly wf = inject(WorkflowService);
  private readonly router = inject(Router);

  protected readonly sheetOpen = signal(false);
  protected readonly sheetTitle = signal('');
  protected readonly sheetRequest = signal<string | null>(null);
  protected readonly firstName = computed(() => this.session.user().name.split(' ')[0]);
  protected readonly notifications = computed(() => this.data.notifications().slice(0, 4));
  protected readonly applications = this.data.grantApplications;

  protected upload(id: string, title: string): void {
    this.sheetRequest.set(id);
    this.sheetTitle.set(title);
    this.sheetOpen.set(true);
  }
  protected openNotification(id: string, link: string | null): void {
    this.wf.markNotificationsRead([id]);
    if (link) this.router.navigateByUrl(link);
  }
  protected grantTitle(id: string) {
    return this.data.grants().find((g) => g.id === id)!.title;
  }
  protected grantInstitution(id: string): string {
    return this.data.grants().find((g) => g.id === id)?.institution ?? '';
  }
  protected dayText(date: string): string {
    const d = daysBetween(this.p.today, date);
    return d < 0 ? `${-d} d ↩` : d === 0 ? '0 d' : `+${d} d`;
  }
}
