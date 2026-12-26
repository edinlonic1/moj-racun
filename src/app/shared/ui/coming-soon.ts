import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/pipes';
import { EmptyStateComponent, PageHeaderComponent } from './primitives';

/** Honest placeholder for screens not built yet (route data: { titleKey }). */
@Component({
  selector: 'app-coming-soon',
  imports: [PageHeaderComponent, EmptyStateComponent, TranslatePipe],
  template: `
    <div class="page">
      <app-page-header [title]="titleKey | t" />
      <div class="card">
        <app-empty
          icon="wrench"
          [title]="'common.comingSoon' | t"
          [message]="'common.comingSoonText' | t"
        />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComingSoonComponent {
  protected readonly titleKey: string =
    inject(ActivatedRoute).snapshot.data['titleKey'] ?? 'common.comingSoon';
}
