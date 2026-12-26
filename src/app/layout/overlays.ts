import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '../core/i18n/pipes';
import { ConfirmService, ToastService } from '../core/ui/ui.services';
import { IconComponent } from '../shared/ui/icon';

@Component({
  selector: 'app-toaster',
  imports: [IconComponent, TranslatePipe],
  template: `
    <div
      class="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 w-[360px] max-w-[calc(100vw-2rem)]"
      aria-live="polite"
    >
      @for (t of toast.toasts(); track t.id) {
        <div class="card shadow-pop flex items-start gap-3 px-4 py-3 animate-in" role="status">
          <span class="mt-0.5" [class]="'text-' + (t.kind === 'error' ? 'danger' : t.kind)">
            <app-icon [name]="icons[t.kind]" [size]="18" />
          </span>
          <p class="flex-1 text-[13px] text-fg">{{ t.message }}</p>
          <button
            type="button"
            class="text-subtle hover:text-fg cursor-pointer"
            (click)="toast.dismiss(t.id)"
            [attr.aria-label]="'common.close' | t"
          >
            <app-icon name="x" [size]="14" />
          </button>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToasterComponent {
  protected readonly toast = inject(ToastService);
  protected readonly icons = {
    success: 'check-circle-2',
    info: 'info',
    warning: 'circle-alert',
    error: 'x-circle',
  };
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [TranslatePipe],
  template: `
    @if (confirm.pending(); as p) {
      <div
        class="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/50"
        (click)="confirm.answer(false)"
        (keydown.escape)="confirm.answer(false)"
      >
        <div
          role="alertdialog"
          aria-modal="true"
          class="card w-full max-w-md shadow-pop animate-in"
          (click)="$event.stopPropagation()"
        >
          <div class="px-5 pt-5">
            <h2 class="text-[15px] font-semibold">{{ p.titleKey | t: p.params }}</h2>
            <p class="mt-2 text-[13px] text-muted">{{ p.messageKey | t: p.params }}</p>
          </div>
          <div class="flex justify-end gap-2 px-5 py-4">
            <button type="button" class="btn btn-secondary" (click)="confirm.answer(false)">
              {{ 'common.cancel' | t }}
            </button>
            <button
              type="button"
              class="btn"
              [class]="p.danger ? 'btn-danger' : 'btn-primary'"
              (click)="confirm.answer(true)"
              autofocus
            >
              {{ p.confirmKey ?? 'common.confirm' | t }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  protected readonly confirm = inject(ConfirmService);
}
