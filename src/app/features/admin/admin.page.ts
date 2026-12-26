import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { PageHeaderComponent } from '../../shared/ui/primitives';

@Component({
  selector: 'app-admin-page',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeaderComponent, ...I18N_PIPES],
  template: `
    <div class="page">
      <app-page-header [title]="'nav.admin' | t" [subtitle]="'admin.subtitle' | t" [demo]="true" />
      <nav class="tabs mb-5 overflow-x-auto">
        @for (tab of tabs; track tab) {
          <a class="tab whitespace-nowrap" routerLinkActive="active" [routerLink]="tab">{{ 'admin.tabs.' + tab | t }}</a>
        }
      </nav>
      <router-outlet />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPage {
  protected readonly tabs = ['overview', 'firms', 'plans', 'usage'];
}
