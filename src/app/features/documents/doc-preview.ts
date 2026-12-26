import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { DocumentFile } from '../../core/data/models';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';

/** Real preview for files uploaded in this session; otherwise a generated card from the (simulated) OCR data. */
@Component({
  selector: 'app-doc-preview',
  imports: [...I18N_PIPES, IconComponent],
  template: `
    <div
      class="rounded-xl border border-line bg-surface-2 overflow-hidden min-h-[320px] flex flex-col"
    >
      @if (doc().status === 'processing') {
        <div class="flex-1 flex flex-col items-center justify-center gap-3 py-16 text-muted">
          <app-icon name="scan-text" [size]="34" class="text-accent animate-pulse" />
          <div class="text-[13px] font-medium text-fg">{{ 'documents.ocrRunning' | t }}</div>
          <div class="h-1.5 w-40 rounded-full bg-surface-3 overflow-hidden">
            <div class="h-full w-1/3 rounded-full bg-accent ocr-bar"></div>
          </div>
        </div>
      } @else if (blob(); as url) {
        @if (doc().mime.startsWith('image/')) {
          <img
            [src]="url"
            [alt]="doc().name"
            class="w-full max-h-[560px] object-contain bg-white"
          />
        } @else if (doc().mime === 'application/pdf') {
          <iframe [src]="safe()" class="w-full h-[520px] bg-white" [title]="doc().name"></iframe>
        } @else {
          <div class="flex-1 flex flex-col items-center justify-center gap-2 py-16 text-muted">
            <app-icon name="file-text" [size]="34" /><span class="text-[13px]">{{
              doc().name
            }}</span>
            <span class="text-xs">{{ 'documents.noInlinePreview' | t }}</span>
          </div>
        }
      } @else {
        <div
          class="m-4 rounded-lg bg-white text-slate-800 shadow-card p-6 text-[12px] leading-relaxed flex-1"
        >
          @if (doc().ocr; as o) {
            <div class="flex justify-between gap-4">
              <div>
                <div class="text-[15px] font-bold">{{ o.supplier }}</div>
                <div class="text-slate-500">JIB {{ o.supplierJib }}</div>
              </div>
              <div class="text-right">
                <div class="font-semibold uppercase tracking-wide text-slate-500 text-[10px]">
                  {{ 'documents.preview.invoice' | t }}
                </div>
                <div class="text-[14px] font-bold">{{ o.invoiceNumber }}</div>
              </div>
            </div>
            <div class="mt-4 flex gap-6 text-slate-600">
              <div>
                {{ 'documents.review.issueDate' | t }}: <b>{{ o.issueDate | date }}</b>
              </div>
              <div>
                {{ 'documents.review.dueDate' | t }}: <b>{{ o.dueDate | date }}</b>
              </div>
            </div>
            <table class="w-full mt-4 border-t border-slate-200">
              <tr class="text-slate-500">
                <td class="py-1.5">{{ 'documents.preview.line' | t }}</td>
                <td class="text-right">{{ 'documents.review.taxBase' | t }}</td>
              </tr>
              <tr class="border-t border-slate-100">
                <td class="py-1.5">{{ doc().name }}</td>
                <td class="text-right tabular">{{ o.taxBase | money: o.currency }}</td>
              </tr>
            </table>
            <div class="mt-3 ml-auto w-48 space-y-1">
              <div class="flex justify-between text-slate-500">
                <span>{{ 'documents.review.vat' | t }}</span><span class="tabular">{{
                  o.vat | money: o.currency
                }}</span>
              </div>
              <div
                class="flex justify-between border-t border-slate-300 pt-1 font-bold text-[13px]"
              >
                <span>{{ 'common.total' | t }}</span><span class="tabular">{{
                  o.total | money: o.currency
                }}</span>
              </div>
            </div>
          } @else {
            <div class="flex items-center gap-3 border-b border-slate-200 pb-3">
              <app-icon [name]="icon()" [size]="26" class="text-slate-400" />
              <div>
                <div class="text-[14px] font-bold break-all">{{ doc().name }}</div>
                <div class="text-slate-500">{{ 'enums.docCategory.' + doc().category | t }}</div>
              </div>
            </div>
            <div class="mt-4 space-y-2" aria-hidden="true">
              @for (w of lines; track $index) {
                <div class="h-2 rounded bg-slate-200" [style.width.%]="w"></div>
              }
            </div>
          }
          <div class="mt-6 text-[10px] text-slate-400">{{ 'documents.preview.simulated' | t }}</div>
        </div>
      }
    </div>
  `,
  styles: `
    @keyframes ocr {
      0% {
        transform: translateX(-100%);
      }
      100% {
        transform: translateX(300%);
      }
    }
    .ocr-bar {
      animation: ocr 1.2s ease-in-out infinite;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocPreviewComponent {
  readonly doc = input.required<DocumentFile>();
  private readonly workflow = inject(WorkflowService);
  protected readonly lines = [92, 100, 84, 96, 70, 100, 88, 54];
  protected readonly blob = computed(() => this.workflow.blobUrls.get(this.doc().id) ?? null);
  private readonly sanitizer = inject(DomSanitizer);
  /** Object URLs are created by this app from user-selected files, so they are trusted for the iframe. */
  protected readonly safe = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(this.blob() ?? ''),
  );
  protected readonly icon = computed(() =>
    this.doc().category === 'bank_statement'
      ? 'landmark'
      : this.doc().category === 'contract'
        ? 'signature'
        : 'file-text',
  );
}
