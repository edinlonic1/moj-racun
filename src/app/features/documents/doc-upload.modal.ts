import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, model, output, signal } from '@angular/core';
import { ScopedData } from '../../core/data/scoped-data';
import { DocumentCategory } from '../../core/data/models';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { DOC_CATEGORIES, formatSize } from './doc-logic';

interface Pending {
  file: File;
  progress: number;
}

/** Drag & drop / picker upload with per-file progress animation; real File objects get an object URL for preview. */
@Component({
  selector: 'app-doc-upload-modal',
  imports: [...I18N_PIPES, IconComponent, ModalComponent, NoticeComponent],
  template: `
    <app-modal [(open)]="open" size="lg" [title]="'documents.upload.title' | t" [subtitle]="'documents.upload.subtitle' | t">
      <div class="grid grid-cols-2 gap-4 mb-4">
        <div>
          <label class="label" for="up-client">{{ 'common.client' | t }} *</label>
          <select id="up-client" class="select" [value]="clientId()" (change)="clientId.set($any($event.target).value)" [class.invalid]="!clientId() && tried()">
            <option value="">{{ 'common.select' | t }}</option>
            @for (c of data.activeClients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
          @if (!clientId() && tried()) { <div class="field-error">{{ 'common.required' | t }}</div> }
        </div>
        <div>
          <label class="label" for="up-cat">{{ 'common.category' | t }}</label>
          <select id="up-cat" class="select" [value]="category()" (change)="category.set($any($event.target).value)">
            <option value="">{{ 'documents.upload.auto' | t }}</option>
            @for (k of categories; track k) { <option [value]="k">{{ 'enums.docCategory.' + k | t }}</option> }
          </select>
        </div>
      </div>

      <label
        class="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-9 text-center cursor-pointer transition-colors"
        [class]="over() ? 'border-accent bg-accent-soft' : 'border-line-strong hover:bg-surface-2'"
        (dragover)="$event.preventDefault(); over.set(true)"
        (dragleave)="over.set(false)"
        (drop)="onDrop($event)"
      >
        <app-icon name="upload" [size]="26" class="text-accent" />
        <span class="text-[13px] font-medium">{{ 'documents.upload.drop' | t }}</span>
        <span class="text-xs text-muted">{{ 'documents.upload.hint' | t }}</span>
        <input type="file" multiple class="sr-only" (change)="onPick($event)" />
      </label>
      <!-- Phones: open the camera directly to photograph a paper document. -->
      <label class="btn btn-secondary w-full h-11 mt-3 cursor-pointer sm:hidden">
        <app-icon name="smartphone" /> {{ 'documents.upload.camera' | t }}
        <input type="file" accept="image/*" capture="environment" class="sr-only" (change)="onPick($event)" />
      </label>

      @if (items().length) {
        <ul class="mt-4 space-y-2">
          @for (it of items(); track $index) {
            <li class="rounded-lg border border-line px-3.5 py-2.5">
              <div class="flex items-center justify-between gap-3 text-[13px]">
                <span class="inline-flex items-center gap-2 min-w-0"><app-icon name="file-text" [size]="15" class="text-subtle" /><span class="truncate">{{ it.file.name }}</span></span>
                <span class="flex items-center gap-2 shrink-0 text-xs text-muted tabular">
                  {{ size(it.file.size) }}
                  @if (!running()) {
                    <button type="button" class="btn-icon size-7" [attr.aria-label]="'common.delete' | t" (click)="remove($index)"><app-icon name="x" [size]="13" /></button>
                  }
                </span>
              </div>
              @if (running()) {
                <div class="mt-2 h-1.5 rounded-full bg-surface-3 overflow-hidden"><div class="h-full rounded-full bg-accent transition-[width]" [style.width.%]="it.progress"></div></div>
              }
            </li>
          }
        </ul>
      }
      <div class="mt-4"><app-notice tone="info">{{ 'documents.upload.note' | t }}</app-notice></div>
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="open.set(false)" [disabled]="running()">{{ 'common.cancel' | t }}</button>
        <button type="button" class="btn btn-primary" [disabled]="running() || !items().length" (click)="start()">
          <app-icon name="upload" /> {{ 'documents.upload.start' | t: { n: items().length } }}
        </button>
      </div>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocUploadModal {
  readonly open = model(false);
  /** Files dropped on the page before the modal opened. */
  readonly initial = input<File[]>([]);
  readonly defaultClientId = input('');
  readonly uploaded = output<string[]>();

  protected readonly data = inject(ScopedData);
  private readonly workflow = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  protected readonly categories = DOC_CATEGORIES;
  protected readonly size = (bytes: number) => formatSize(Math.max(1, Math.round(bytes / 1024)));

  protected readonly items = signal<Pending[]>([]);
  protected readonly clientId = signal('');
  protected readonly category = signal<DocumentCategory | ''>('');
  protected readonly over = signal(false);
  protected readonly running = signal(false);
  protected readonly tried = signal(false);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.items.set(this.initial().map((file) => ({ file, progress: 0 })));
      this.clientId.set(this.defaultClientId());
      this.category.set('');
      this.running.set(false);
      this.tried.set(false);
    });
    inject(DestroyRef).onDestroy(() => this.timer && clearInterval(this.timer));
  }

  protected onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.over.set(false);
    this.add(Array.from(ev.dataTransfer?.files ?? []));
  }
  protected onPick(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.add(Array.from(input.files ?? []));
    input.value = '';
  }
  private add(files: File[]): void {
    this.items.update((l) => [...l, ...files.map((file) => ({ file, progress: 0 }))]);
  }
  protected remove(i: number): void {
    this.items.update((l) => l.filter((_, idx) => idx !== i));
  }

  protected start(): void {
    this.tried.set(true);
    if (!this.clientId() || !this.items().length) return;
    this.running.set(true);
    const ids: string[] = [];
    const done = new Set<number>();
    this.timer = setInterval(() => {
      // Closed mid-upload (Esc/backdrop): stop, so a reopened modal never shares this timer's indices.
      if (!this.open()) {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.running.set(false);
        return;
      }
      this.items.update((l) =>
        l.map((it, i) => ({ ...it, progress: Math.min(100, it.progress + 9 + ((i * 7) % 11)) })),
      );
      this.items().forEach((it, i) => {
        if (it.progress < 100 || done.has(i)) return;
        done.add(i);
        const doc = this.workflow.uploadDocument({
          clientId: this.clientId(),
          name: it.file.name,
          sizeKb: Math.max(1, Math.round(it.file.size / 1024)),
          mime: it.file.type || 'application/octet-stream',
          category: this.category() || undefined,
          source: 'office',
          blobUrl: URL.createObjectURL(it.file),
        });
        ids.push(doc.id);
      });
      if (done.size === this.items().length) {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.toast.success('documents.upload.done', { n: ids.length });
        this.uploaded.emit(ids);
        this.open.set(false);
      }
    }, 90);
  }
}
