import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PortalService } from './portal.service';
import { UploadSheet } from './upload-sheet';

@Component({
  selector: 'app-portal-requests',
  imports: [...I18N_PIPES, IconComponent, EmptyStateComponent, StatusBadgeComponent, UploadSheet],
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">{{ 'portal.requests.title' | t }}</h1>
    <p class="text-[13.5px] text-muted mt-1 mb-5">{{ 'portal.requests.subtitle' | t }}</p>
    <div class="space-y-2.5">
      @for (r of p.requests(); track r.id) {
        <div class="card rounded-2xl p-4 flex flex-wrap items-center gap-3" [class.border-warning]="r.status === 'open'">
          <span class="size-10 rounded-xl inline-flex items-center justify-center shrink-0" [class]="r.status === 'open' ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'">
            <app-icon [name]="r.status === 'open' ? 'file-up' : 'check-circle-2'" [size]="20" />
          </span>
          <div class="flex-1 min-w-[180px]">
            <div class="text-[14px] font-semibold">{{ r.title }}</div>
            <div class="text-xs text-muted mt-0.5">{{ 'enums.docCategory.' + r.category | t }} · {{ 'portal.requests.due' | t: { date: (r.dueDate | date) } }}</div>
          </div>
          <app-status domain="request" [value]="r.status" />
          @if (r.status === 'open') {
            <button type="button" class="btn btn-primary h-10 w-full sm:w-auto" (click)="upload(r.id, r.title)"><app-icon name="upload" /> {{ 'portal.requests.upload' | t }}</button>
          }
        </div>
      } @empty {
        <app-empty icon="inbox" [title]="'portal.requests.empty' | t" [message]="'portal.requests.emptyHint' | t" />
      }
    </div>
    <app-upload-sheet [(open)]="open" [title]="title()" [requestId]="requestId()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalRequestsPage {
  protected readonly p = inject(PortalService);
  protected readonly open = signal(false);
  protected readonly title = signal('');
  protected readonly requestId = signal<string | null>(null);
  protected upload(id: string, title: string): void {
    this.requestId.set(id);
    this.title.set(title);
    this.open.set(true);
  }
}
