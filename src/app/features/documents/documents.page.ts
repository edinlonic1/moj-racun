import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { DocumentCategory, DocumentFile } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { EmptyStateComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { DocDetailDrawer } from './doc-detail.drawer';
import { DOC_CATEGORIES, DOC_SOURCES, DOC_STATUSES, formatSize } from './doc-logic';
import { DocReviewModal } from './doc-review.modal';
import { DocUploadModal } from './doc-upload.modal';

const CATEGORY_ICON: Record<DocumentCategory, string> = {
  purchase_invoice: 'file-input',
  sales_invoice: 'file-output',
  bank_statement: 'landmark',
  contract: 'signature',
  payroll: 'users',
  tax: 'percent',
  registration: 'building-2',
  grant_application: 'gift',
  other: 'file-text',
};

type Tab = 'library' | 'queue';

@Component({
  selector: 'app-documents-page',
  imports: [
    ...I18N_PIPES,
    IconComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    DocDetailDrawer,
    DocReviewModal,
    DocUploadModal,
  ],
  templateUrl: './documents.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentsPage {
  protected readonly data = inject(ScopedData);
  protected readonly session = inject(SessionService);
  private readonly workflow = inject(WorkflowService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  protected readonly categories = DOC_CATEGORIES;
  protected readonly statuses = DOC_STATUSES;
  protected readonly sources = DOC_SOURCES;
  protected readonly icon = CATEGORY_ICON;
  protected readonly size = formatSize;

  protected readonly tab = signal<Tab>('library');
  protected readonly view = signal<'grid' | 'list'>('grid');
  protected readonly category = signal<DocumentCategory | ''>('');
  protected readonly clientId = signal('');
  protected readonly status = signal('');
  protected readonly source = signal('');
  protected readonly tag = signal('');
  protected readonly sortChoice = signal('date-desc');

  protected readonly openId = signal<string | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly reviewOpen = signal(false);
  protected readonly uploadOpen = signal(false);
  protected readonly dropped = signal<File[]>([]);
  protected readonly dragging = signal(false);

  protected readonly current = computed(() => this.data.documents().find((d) => d.id === this.openId()) ?? null);
  protected readonly clientName = (id: string) => this.data.client(id)?.name ?? '—';

  protected readonly allTags = computed(() => [...new Set(this.data.documents().flatMap((d) => d.tags))].sort());

  /** Documents matching every filter except the category (so sidebar counts stay meaningful). */
  private readonly base = computed(() => {
    const cl = this.clientId();
    const st = this.status();
    const so = this.source();
    const tg = this.tag();
    return this.data
      .documents()
      .filter(
        (d) =>
          (st ? d.status === st : d.status !== 'archived') &&
          (!cl || d.clientId === cl) &&
          (!so || d.source === so) &&
          (!tg || d.tags.includes(tg)),
      );
  });
  protected readonly baseTotal = computed(() => this.base().length);
  protected readonly categoryCounts = computed(() => {
    const m: Record<string, number> = {};
    for (const d of this.base()) m[d.category] = (m[d.category] ?? 0) + 1;
    return m;
  });
  private readonly rows = computed(() => {
    const k = this.category();
    return k ? this.base().filter((d) => d.category === k) : this.base();
  });

  protected readonly table = createTable(this.rows, {
    pageSize: 12,
    initialSort: ['date', 'desc'],
    search: (d) => [d.name, d.tags.join(' '), d.ocr?.supplier ?? '', this.clientName(d.clientId)].join(' '),
    sort: {
      name: (d) => d.name,
      client: (d) => this.clientName(d.clientId),
      category: (d) => this.i18n.t('enums.docCategory.' + d.category),
      date: (d) => d.uploadedAt,
      size: (d) => d.sizeKb,
      status: (d) => d.status,
    },
  });

  private readonly queueRows = computed(() => this.data.documents().filter((d) => d.status === 'review'));
  protected readonly queue = createTable(this.queueRows, {
    pageSize: 10,
    initialSort: ['date', 'asc'],
    search: (d) => d.name + ' ' + (d.ocr?.supplier ?? '') + ' ' + this.clientName(d.clientId),
    sort: {
      name: (d) => d.name,
      client: (d) => this.clientName(d.clientId),
      supplier: (d) => d.ocr?.supplier ?? '',
      total: (d) => d.ocr?.total ?? 0,
      confidence: (d) => d.ocr?.confidence ?? 0,
      date: (d) => d.uploadedAt,
    },
  });
  protected readonly processingCount = computed(() => this.data.documents().filter((d) => d.status === 'processing').length);

  private readonly openParam = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('open'))),
    { initialValue: null },
  );

  constructor() {
    // Seeded documents stuck in "processing" have no running timer: finish them so the demo never hangs.
    for (const d of untracked(() => this.data.documents()))
      if (d.status === 'processing') this.workflow.runOcr(d.id);

    effect(() => {
      const id = this.openParam();
      const doc = id ? this.data.documents().find((d) => d.id === id) : undefined;
      if (!doc) return;
      untracked(() => {
        this.openDoc(doc);
        void this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true });
      });
    });
  }

  protected openDoc(d: DocumentFile): void {
    this.openId.set(d.id);
    if (d.status === 'review' && this.session.allowed('document.approve')) {
      this.drawerOpen.set(false);
      this.reviewOpen.set(true);
    } else this.drawerOpen.set(true);
  }
  protected showDetails(id: string): void {
    this.reviewOpen.set(false);
    this.openId.set(id);
    this.drawerOpen.set(true);
  }
  protected startReview(id: string): void {
    this.drawerOpen.set(false);
    this.openId.set(id);
    this.reviewOpen.set(true);
  }

  protected setView(v: 'grid' | 'list'): void {
    this.view.set(v);
    this.table.pageSize.set(v === 'grid' ? 12 : 10);
    this.table.page.set(1);
  }
  protected setCategory(k: DocumentCategory | ''): void {
    this.category.set(k);
    this.table.page.set(1);
  }
  protected setFilter(sig: { set(v: string): void }, v: string): void {
    sig.set(v);
    this.table.page.set(1);
  }
  protected setSort(v: string): void {
    this.sortChoice.set(v);
    const [key, dir] = v.split('-');
    this.table.sortKey.set(key);
    this.table.sortDir.set(dir === 'desc' ? 'desc' : 'asc');
  }
  protected readonly filtersActive = computed(
    () => !!(this.category() || this.clientId() || this.status() || this.source() || this.tag() || this.table.query()),
  );
  protected clear(): void {
    this.category.set('');
    this.clientId.set('');
    this.status.set('');
    this.source.set('');
    this.tag.set('');
    this.table.setQuery('');
  }

  protected openUpload(files: File[] = []): void {
    this.dropped.set(files);
    this.uploadOpen.set(true);
  }
  protected onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(false);
    this.openUpload(Array.from(ev.dataTransfer?.files ?? []));
  }
}
