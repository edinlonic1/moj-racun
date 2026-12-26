import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { AvatarComponent, NoticeComponent } from '../../shared/ui/primitives';
import { IconComponent } from '../../shared/ui/icon';
import { PortalService } from './portal.service';

const PREFS = ['requests', 'deadlines', 'grants', 'messages'];

@Component({
  selector: 'app-portal-profile',
  imports: [...I18N_PIPES, AvatarComponent, IconComponent, NoticeComponent],
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">{{ 'portal.profile.title' | t }}</h1>
    <p class="text-[13.5px] text-muted mt-1 mb-4">{{ 'portal.profile.subtitle' | t }}</p>
    @if (p.client(); as c) {
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section class="card rounded-2xl">
          <div class="card-header"><h2 class="card-title">{{ 'portal.profile.company' | t }}</h2></div>
          <dl class="divide-y divide-line text-[13.5px]">
            @for (row of rows(); track row[0]) {
              <div class="flex justify-between gap-4 px-4 py-2.5"><dt class="text-muted">{{ 'portal.profile.' + row[0] | t }}</dt><dd class="font-medium text-right">{{ row[1] }}</dd></div>
            }
          </dl>
          <div class="p-4"><button type="button" class="btn btn-secondary w-full h-10" (click)="requestChange()"><app-icon name="pen-line" /> {{ 'portal.profile.requestChange' | t }}</button></div>
        </section>
        <div class="space-y-5">
          <section class="card rounded-2xl">
            <div class="card-header"><h2 class="card-title">{{ 'portal.profile.users' | t }}</h2></div>
            <ul>
              @for (u of p.users(); track u.id) {
                <li class="flex items-center gap-3 px-4 py-3 border-b border-line last:border-0">
                  <app-avatar [name]="u.name" [size]="34" />
                  <div class="flex-1 min-w-0"><div class="text-[13.5px] font-medium">{{ u.name }}</div><div class="text-xs text-muted truncate">{{ u.email }}</div></div>
                  <span class="badge badge-neutral">{{ 'roles.' + u.role | t }}</span>
                </li>
              }
            </ul>
          </section>
          <section class="card rounded-2xl">
            <div class="card-header"><h2 class="card-title">{{ 'portal.profile.notifications' | t }}</h2></div>
            <div class="card-body space-y-3">
              @for (k of prefs; track k) {
                <label class="flex items-center justify-between gap-3 text-[13.5px] cursor-pointer">
                  <span>{{ 'portal.profile.pref.' + k | t }}</span>
                  <input type="checkbox" class="size-5" [checked]="p.prefs()[k]" (change)="p.setPref(k, $any($event.target).checked)" />
                </label>
              }
              <app-notice tone="info">{{ 'portal.profile.prefNote' | t }}</app-notice>
            </div>
          </section>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalProfilePage {
  protected readonly p = inject(PortalService);
  private readonly toast = inject(ToastService);
  protected readonly prefs = PREFS;
  protected rows(): [string, string][] {
    const c = this.p.client();
    if (!c) return [];
    return [
      ['name', c.name],
      ['jib', c.jib],
      ['vat', c.vatNumber ?? '—'],
      ['address', `${c.address}, ${c.city}`],
      ['contact', c.contactPerson],
      ['email', c.email],
      ['phone', c.phone],
    ];
  }
  protected requestChange(): void {
    this.toast.success('portal.profile.changeRequested');
  }
}
