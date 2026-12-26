import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DemoStore } from '../../core/data/demo-store';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { IconComponent } from '../../shared/ui/icon';
import { NoticeComponent } from '../../shared/ui/primitives';
import { PlanCatalog } from '../admin/plans';

@Component({
  selector: 'app-settings-demo-data',
  imports: [IconComponent, NoticeComponent, ...I18N_PIPES],
  template: `
    <div class="mb-4"><app-notice tone="info">{{ 'settings.demo.notice' | t }}</app-notice></div>
    <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'settings.demo.state' | t }}</h2></div>
        <div class="card-body space-y-2 text-[13px]">
          <div class="flex justify-between"><span class="text-muted">{{ 'settings.demo.seededAt' | t }}</span><b class="tabular">{{ store.state().seededAt | datetime }}</b></div>
          <div class="flex justify-between"><span class="text-muted">{{ 'settings.demo.clients' | t }}</span><b class="tabular">{{ store.state().clients.length }}</b></div>
          <div class="flex justify-between"><span class="text-muted">{{ 'settings.demo.invoices' | t }}</span><b class="tabular">{{ store.state().invoices.length }}</b></div>
          <div class="flex justify-between"><span class="text-muted">{{ 'settings.demo.documents' | t }}</span><b class="tabular">{{ store.state().documents.length }}</b></div>
          <div class="flex justify-between"><span class="text-muted">{{ 'settings.demo.entries' | t }}</span><b class="tabular">{{ store.state().journalEntries.length }}</b></div>
        </div>
      </section>
      <section class="card">
        <div class="card-header"><h2 class="card-title">{{ 'settings.demo.actions' | t }}</h2></div>
        <div class="card-body space-y-3">
          <button type="button" class="btn btn-secondary w-full justify-start" (click)="exportJson()">
            <app-icon name="download" [size]="15" /> {{ 'settings.demo.export' | t }}
          </button>
          <button type="button" class="btn btn-danger w-full justify-start" (click)="reset()">
            <app-icon name="rotate-ccw" [size]="15" /> {{ 'settings.demo.reset' | t }}
          </button>
        </div>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DemoDataTab {
  protected readonly store = inject(DemoStore);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly plans = inject(PlanCatalog);

  protected exportJson(): void {
    const blob = new Blob([JSON.stringify(this.store.state(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mojracun-demo-state-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast.success('settings.demo.exported');
  }

  protected async reset(): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'shell.resetTitle',
      messageKey: 'shell.resetMessage',
      confirmKey: 'shell.resetConfirm',
      danger: true,
    });
    if (!ok) return;
    this.store.reset();
    this.plans.resetPrices();
    this.toast.success('shell.resetDone');
  }
}
