import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DocumentFile } from '../../core/data/models';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { downloadBlob } from '../clients/client-logic';
import { DOC_CATEGORIES, documentText, formatSize } from '../documents/doc-logic';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent } from '../../shared/ui/primitives';
import { PaginationComponent, SearchInputComponent, createTable } from '../../shared/ui/table';
import { PortalService } from './portal.service';
import { UploadSheet } from './upload-sheet';

@Component({
  selector: 'app-portal-documents',
  imports: [...I18N_PIPES, IconComponent, EmptyStateComponent, PaginationComponent, SearchInputComponent, UploadSheet],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3 mb-4">
      <div><h1 class="text-2xl font-semibold tracking-tight">{{ 'portal.documents.title' | t }}</h1>
        <p class="text-[13.5px] text-muted mt-1">{{ 'portal.documents.subtitle' | t }}</p></div>
      <button type="button" class="btn btn-primary h-10" (click)="sheet.set(true)"><app-icon name="upload" /> {{ 'portal.documents.upload' | t }}</button>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-2 mb-3">
      <app-search-input [value]="table.query()" [placeholder]="'portal.documents.search' | t" (valueChange)="table.setQuery($event)" />
      <select class="select" [value]="category()" (change)="category.set($any($event.target).value); table.page.set(1)" [attr.aria-label]="'common.category' | t">
        <option value="">{{ 'common.all' | t }}</option>
        @for (c of categories; track c) { <option [value]="c">{{ 'enums.docCategory.' + c | t }}</option> }
      </select>
    </div>
    <div class="card rounded-2xl">
      <ul>
        @for (d of table.rows(); track d.id) {
          <li class="flex items-center gap-3 px-4 py-3 border-b border-line last:border-0">
            <span class="size-10 rounded-xl bg-accent-soft text-accent inline-flex items-center justify-center shrink-0"><app-icon name="file-text" [size]="19" /></span>
            <div class="flex-1 min-w-0">
              <div class="text-[13.5px] font-medium truncate">{{ d.name }}</div>
              <div class="text-xs text-muted truncate">{{ 'enums.docCategory.' + d.category | t }} · {{ d.uploadedAt | date }} · {{ size(d.sizeKb) }}</div>
            </div>
            <button type="button" class="btn-icon" [attr.aria-label]="'common.download' | t" (click)="download(d)"><app-icon name="download" /></button>
          </li>
        } @empty { <app-empty icon="folder-open" [title]="'portal.documents.empty' | t" [message]="'common.noResults' | t" /> }
      </ul>
      <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
    </div>
    <app-upload-sheet [(open)]="sheet" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalDocumentsPage {
  private readonly p = inject(PortalService);
  private readonly wf = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  protected readonly categories = DOC_CATEGORIES;
  protected readonly sheet = signal(false);
  protected readonly category = signal('');
  protected readonly size = formatSize;
  private readonly rows = computed(() =>
    this.p.documents().filter((d) => !this.category() || d.category === this.category()),
  );
  protected readonly table = createTable<DocumentFile>(this.rows, {
    search: (d) => d.name,
    pageSize: 8,
    initialSort: ['date', 'desc'],
    sort: { date: (d) => d.uploadedAt },
  });

  protected download(d: DocumentFile): void {
    const url = this.wf.blobUrls.get(d.id);
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.download = d.name;
      a.click();
    } else downloadBlob(documentText(d), d.name.replace(/\.[^.]+$/, '') + '.txt', 'text/plain;charset=utf-8');
    this.toast.success('portal.documents.downloaded', { name: d.name });
  }
}
