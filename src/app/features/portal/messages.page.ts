import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore, newId, nowIso } from '../../core/data/demo-store';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { AvatarComponent, EmptyStateComponent } from '../../shared/ui/primitives';
import { PortalService } from './portal.service';

@Component({
  selector: 'app-portal-messages',
  imports: [...I18N_PIPES, IconComponent, AvatarComponent, EmptyStateComponent],
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">{{ 'portal.messages.title' | t }}</h1>
    <p class="text-[13.5px] text-muted mt-1 mb-4">{{ 'portal.messages.subtitle' | t: { name: p.accountant()?.name } }}</p>
    <div class="card rounded-2xl flex flex-col h-[calc(100vh-290px)] min-h-[360px]">
      <div class="flex-1 overflow-y-auto p-4 space-y-3">
        @for (m of messages(); track m.id) {
          <div class="flex gap-2" [class.flex-row-reverse]="m.from === 'client'">
            <app-avatar [name]="m.authorName" [size]="28" />
            <div class="max-w-[78%]">
              <div class="rounded-2xl px-3.5 py-2 text-[13.5px] whitespace-pre-line" [class]="m.from === 'client' ? 'bg-accent text-white rounded-tr-sm' : 'bg-surface-3 rounded-tl-sm'">{{ m.body }}</div>
              <div class="text-[11px] text-subtle mt-0.5 px-1" [class.text-right]="m.from === 'client'">{{ m.authorName }} · {{ m.at | datetime }}</div>
            </div>
          </div>
        } @empty { <app-empty icon="messages-square" [title]="'portal.messages.empty' | t" /> }
      </div>
      <form class="flex gap-2 p-3 border-t border-line" (submit)="send($event)">
        <input class="input h-11" [value]="draft()" (input)="draft.set($any($event.target).value)" [placeholder]="'portal.messages.placeholder' | t" [attr.aria-label]="'portal.messages.placeholder' | t" />
        <button type="submit" class="btn btn-primary h-11 px-4" [disabled]="!draft().trim()" [attr.aria-label]="'portal.messages.send' | t"><app-icon name="send" /></button>
      </form>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalMessagesPage {
  protected readonly p = inject(PortalService);
  private readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  protected readonly draft = signal('');
  protected readonly messages = computed(() => [...this.data.messages()].sort((a, b) => a.at.localeCompare(b.at)));

  protected send(e: Event): void {
    e.preventDefault();
    const body = this.draft().trim();
    const clientId = this.session.clientId();
    if (!body || !clientId) return;
    this.store.update('messages', (l) => [
      ...l,
      { id: newId('m'), clientId, from: 'client', authorName: this.session.user().name, body, at: nowIso(), read: false },
    ]);
    this.draft.set('');
    this.toast.success('portal.messages.sent');
  }
}
