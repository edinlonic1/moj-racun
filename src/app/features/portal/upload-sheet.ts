import { ChangeDetectionStrategy, Component, HostListener, effect, inject, input, model, output, signal } from '@angular/core';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { formatSize } from '../documents/doc-logic';
import { PortalService } from './portal.service';

/** Mobile-first upload sheet (bottom sheet on phones, dialog on desktop). Camera capture on mobile, drag & drop on desktop. */
@Component({
  selector: 'app-upload-sheet',
  imports: [...I18N_PIPES, IconComponent],
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center" (click)="close()">
        <div role="dialog" aria-modal="true" [attr.aria-label]="'portal.upload.title' | t"
          class="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl shadow-pop p-5 pb-8 sm:pb-5 animate-in max-h-[92vh] overflow-y-auto"
          (click)="$event.stopPropagation()">
          <div class="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong sm:hidden"></div>
          @if (sent()) {
            <div class="text-center py-6">
              <span class="inline-flex size-14 items-center justify-center rounded-full bg-success-soft text-success mb-3"><app-icon name="check-circle-2" [size]="30" /></span>
              <h2 class="text-lg font-semibold">{{ 'portal.upload.sent' | t }}</h2>
              <p class="text-[13px] text-muted mt-1">{{ 'portal.upload.sentHint' | t }}</p>
              <button type="button" class="btn btn-primary mt-5 w-full h-11" (click)="close()">{{ 'common.close' | t }}</button>
            </div>
          } @else {
            <div class="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 class="text-lg font-semibold">{{ title() || ('portal.upload.title' | t) }}</h2>
                <p class="text-[13px] text-muted mt-0.5">{{ 'portal.upload.hint' | t }}</p>
              </div>
              <button type="button" class="btn-icon" (click)="close()" [attr.aria-label]="'common.close' | t"><app-icon name="x" /></button>
            </div>
            @if (file(); as f) {
              <div class="flex items-center gap-3 rounded-xl border border-line p-3">
                <app-icon name="file-text" class="text-accent" [size]="22" />
                <div class="flex-1 min-w-0"><div class="text-[13px] font-medium truncate">{{ f.name }}</div><div class="text-xs text-muted">{{ size(f) }}</div></div>
                <button type="button" class="btn-icon" (click)="file.set(null)" [attr.aria-label]="'common.delete' | t"><app-icon name="x" [size]="15" /></button>
              </div>
              <button type="button" class="btn btn-primary w-full h-12 mt-4 text-[15px]" [disabled]="busy()" (click)="send()">
                <app-icon [name]="busy() ? 'loader-2' : 'send'" /> {{ 'portal.upload.send' | t }}
              </button>
            } @else {
              <label class="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-5 py-8 text-center cursor-pointer transition-colors"
                [class]="over() ? 'border-accent bg-accent-soft' : 'border-line-strong hover:bg-surface-2'"
                (dragover)="$event.preventDefault(); over.set(true)" (dragleave)="over.set(false)" (drop)="drop($event)">
                <app-icon name="upload" [size]="28" class="text-accent" />
                <span class="text-[14px] font-medium">{{ 'portal.upload.choose' | t }}</span>
                <span class="text-xs text-muted hidden sm:block">{{ 'portal.upload.drop' | t }}</span>
                <input type="file" class="sr-only" accept="image/*,application/pdf,.xls,.xlsx,.doc,.docx" (change)="pick($event)" />
              </label>
              <label class="btn btn-secondary w-full h-12 mt-3 cursor-pointer sm:hidden">
                <app-icon name="smartphone" /> {{ 'portal.upload.camera' | t }}
                <input type="file" class="sr-only" accept="image/*" capture="environment" (change)="pick($event)" />
              </label>
            }
          }
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UploadSheet {
  readonly open = model(false);
  readonly title = input('');
  /** When set, the upload fulfils this document request; otherwise it is a free upload. */
  readonly requestId = input<string | null>(null);
  readonly done = output<void>();

  private readonly wf = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  private readonly portal = inject(PortalService);
  protected readonly file = signal<File | null>(null);
  protected readonly over = signal(false);
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly size = (f: File) => formatSize(Math.max(1, Math.round(f.size / 1024)));

  constructor() {
    effect(() => {
      if (this.open()) {
        this.file.set(null);
        this.sent.set(false);
        this.busy.set(false);
        this.over.set(false);
      }
    });
  }

  @HostListener('document:keydown.escape')
  close(): void {
    this.open.set(false);
  }

  protected pick(e: Event): void {
    const input = e.target as HTMLInputElement;
    this.file.set(input.files?.[0] ?? null);
    input.value = '';
  }
  protected drop(e: DragEvent): void {
    e.preventDefault();
    this.over.set(false);
    this.file.set(e.dataTransfer?.files?.[0] ?? null);
  }

  protected send(): void {
    const f = this.file();
    const clientId = this.portal.client()?.id;
    if (!f || !clientId) return;
    this.busy.set(true);
    const meta = { name: f.name, sizeKb: Math.max(1, Math.round(f.size / 1024)), mime: f.type || 'application/octet-stream', blobUrl: URL.createObjectURL(f) };
    // Short delay so the sending state is visible (simulated network).
    setTimeout(() => {
      const rid = this.requestId();
      const doc = rid
        ? this.wf.fulfillRequest(rid, meta)
        : this.wf.uploadDocument({ ...meta, clientId, source: 'portal' });
      this.busy.set(false);
      if (!doc) {
        this.toast.error('common.error');
        return;
      }
      this.sent.set(true);
      this.done.emit();
    }, 700);
  }
}
