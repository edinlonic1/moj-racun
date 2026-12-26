import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore, nowIso } from '../../core/data/demo-store';
import { DocumentFile } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { DrawerComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { downloadBlob } from '../clients/client-logic';
import { DocPreviewComponent } from './doc-preview';
import { documentText, formatSize } from './doc-logic';

type Access = DocumentFile['access'];

@Component({
  selector: 'app-doc-detail-drawer',
  imports: [...I18N_PIPES, RouterLink, IconComponent, DrawerComponent, StatusBadgeComponent, DocPreviewComponent],
  templateUrl: './doc-detail.drawer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocDetailDrawer {
  readonly open = model(false);
  readonly doc = input<DocumentFile | null>(null);
  readonly review = output<string>();

  protected readonly data = inject(ScopedData);
  protected readonly session = inject(SessionService);
  private readonly store = inject(DemoStore);
  private readonly workflow = inject(WorkflowService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly accesses: Access[] = ['office', 'shared_with_client', 'restricted'];
  protected readonly tagDraft = signal('');
  protected readonly size = formatSize;
  protected readonly client = computed(() => this.data.client(this.doc()?.clientId));
  protected readonly canReview = computed(
    () => this.doc()?.status === 'review' && this.session.allowed('document.approve'),
  );

  private patch(fn: (d: DocumentFile) => DocumentFile): void {
    const id = this.doc()?.id;
    if (id) this.store.update('documents', (list) => list.map((d) => (d.id === id ? fn(d) : d)));
  }

  protected addTag(): void {
    const t = this.tagDraft().trim().toLowerCase();
    if (!t) return;
    this.patch((d) => ({ ...d, tags: d.tags.includes(t) ? d.tags : [...d.tags, t] }));
    this.tagDraft.set('');
  }
  protected removeTag(tag: string): void {
    this.patch((d) => ({ ...d, tags: d.tags.filter((x) => x !== tag) }));
  }
  protected setAccess(v: string): void {
    this.patch((d) => ({ ...d, access: v as Access }));
    this.toast.success('documents.detail.accessSaved');
  }

  protected newVersion(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    const d = this.doc();
    if (!f || !d) return;
    const sizeKb = Math.max(1, Math.round(f.size / 1024));
    const url = URL.createObjectURL(f);
    this.workflow.blobUrls.set(d.id, url);
    this.patch((x) => ({
      ...x,
      sizeKb,
      mime: f.type || x.mime,
      versions: [
        ...x.versions,
        { version: x.versions.length + 1, at: nowIso(), by: this.session.user().name, note: f.name, sizeKb },
      ],
    }));
    if (d.category === 'purchase_invoice') {
      this.workflow.runOcr(d.id);
      this.toast.info('documents.detail.versionOcr');
    } else this.toast.success('documents.detail.versionAdded');
    this.workflow.audit('document.version', d.name);
    input.value = '';
  }

  protected download(): void {
    const d = this.doc();
    if (!d) return;
    const url = this.workflow.blobUrls.get(d.id);
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.download = d.name;
      a.click();
    } else downloadBlob(documentText(d), d.name.replace(/\.[^.]+$/, '') + '.txt', 'text/plain;charset=utf-8');
    this.toast.success('documents.detail.downloaded', { name: d.name });
  }

  protected async archive(): Promise<void> {
    const d = this.doc();
    if (!d) return;
    const ok = await this.confirm.ask({
      titleKey: 'documents.detail.archiveTitle',
      messageKey: 'documents.detail.archiveMessage',
      params: { name: d.name },
      confirmKey: 'common.archive',
      danger: true,
    });
    if (!ok) return;
    this.patch((x) => ({ ...x, status: 'archived' }));
    this.workflow.audit('document.archive', d.name);
    this.toast.success('documents.detail.archived');
    this.open.set(false);
  }
}
