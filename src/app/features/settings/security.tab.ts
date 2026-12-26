import { ChangeDetectionStrategy, Component } from '@angular/core';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { IconComponent } from '../../shared/ui/icon';
import { NoticeComponent } from '../../shared/ui/primitives';

type Readiness = 'demo' | 'required';
const ITEMS: { key: string; icon: string; status: Readiness }[] = [
  { key: 'auth', icon: 'key-round', status: 'demo' },
  { key: 'authz', icon: 'shield-check', status: 'demo' },
  { key: 'tenant', icon: 'database', status: 'demo' },
  { key: 'encryption', icon: 'lock', status: 'required' },
  { key: 'backup', icon: 'rotate-ccw', status: 'required' },
  { key: 'pentest', icon: 'shield', status: 'required' },
  { key: 'gdpr', icon: 'file-check-2', status: 'required' },
  { key: 'tax', icon: 'calculator', status: 'demo' },
  { key: 'integrations', icon: 'plug', status: 'demo' },
  { key: 'monitoring', icon: 'gauge', status: 'required' },
];

@Component({
  selector: 'app-settings-security',
  imports: [IconComponent, NoticeComponent, ...I18N_PIPES],
  template: `
    <div class="mb-4"><app-notice tone="warning">{{ 'settings.security.intro' | t }}</app-notice></div>
    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
      @for (i of items; track i.key) {
        <article class="card p-5 flex gap-4">
          <span class="inline-flex size-10 shrink-0 items-center justify-center rounded-xl" [class]="i.status === 'demo' ? 'bg-warning-soft text-warning' : 'bg-info-soft text-info'">
            <app-icon [name]="i.icon" [size]="18" />
          </span>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-[14px] font-semibold text-fg">{{ 'settings.security.item.' + i.key + '.title' | t }}</h3>
              <span class="badge" [class]="i.status === 'demo' ? 'badge-warning' : 'badge-info'">{{ 'settings.security.status_' + i.status | t }}</span>
            </div>
            <p class="mt-1 text-[13px] text-muted">{{ 'settings.security.item.' + i.key + '.text' | t }}</p>
          </div>
        </article>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecurityTab {
  protected readonly items = ITEMS;
}
