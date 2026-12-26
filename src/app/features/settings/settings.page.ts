import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { PageHeaderComponent } from '../../shared/ui/primitives';

export const SETTINGS_TABS = [
  'profile',
  'office',
  'users',
  'tax-rules',
  'subscription',
  'audit',
  'security',
  'demo-data',
] as const;

@Component({
  selector: 'app-settings-page',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeaderComponent, ...I18N_PIPES],
  template: `
    <div class="page">
      <app-page-header [title]="'nav.settings' | t" [subtitle]="'settings.subtitle' | t" />
      <nav class="tabs mb-5 overflow-x-auto" [attr.aria-label]="'nav.settings' | t">
        @for (tab of tabs; track tab) {
          <a class="tab whitespace-nowrap" routerLinkActive="active" [routerLink]="tab">{{
            'settings.tabs.' + tab | t
          }}</a>
        }
      </nav>
      <router-outlet />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  protected readonly tabs = SETTINGS_TABS;
}
