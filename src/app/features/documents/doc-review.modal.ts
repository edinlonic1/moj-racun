import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { addDays, today } from '../../core/data/dates';
import { DemoStore } from '../../core/data/demo-store';
import { DocumentFile, JournalEntry, OcrResult } from '../../core/data/models';
import { parseMoney } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { DocPreviewComponent } from './doc-preview';
import { LOW_CONFIDENCE, fieldConfidence, totalsConsistent } from './doc-logic';

const amount = (v: string) => (parseMoney(v) === null ? { amount: true } : null);
const fmt = (c: number) => (c / 100).toFixed(2).replace('.', ',');

/** Scenario 2: side-by-side OCR review & approval. */
@Component({
  selector: 'app-doc-review-modal',
  imports: [...I18N_PIPES, ReactiveFormsModule, RouterLink, IconComponent, ModalComponent, NoticeComponent, DocPreviewComponent],
  templateUrl: './doc-review.modal.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocReviewModal {
  readonly open = model(false);
  readonly doc = input<DocumentFile | null>(null);
  readonly details = output<string>();

  protected readonly data = inject(ScopedData);
  protected readonly session = inject(SessionService);
  private readonly workflow = inject(WorkflowService);
  private readonly store = inject(DemoStore);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly submitted = signal(false);
  protected readonly approved = signal<JournalEntry | null>(null);
  protected readonly low = LOW_CONFIDENCE;

  protected readonly accounts = computed(() =>
    this.data.accounts().filter((a) => a.postable && a.active && a.code.startsWith('5')),
  );
  protected readonly client = computed(() => this.data.client(this.doc()?.clientId));

  protected readonly form = new FormGroup({
    supplier: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    supplierJib: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^\d{12,13}$/)] }),
    invoiceNumber: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    issueDate: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    dueDate: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    taxBase: new FormControl('', { nonNullable: true, validators: [Validators.required, (c) => amount(String(c.value))] }),
    vat: new FormControl('', { nonNullable: true, validators: [Validators.required, (c) => amount(String(c.value))] }),
    total: new FormControl('', { nonNullable: true, validators: [Validators.required, (c) => amount(String(c.value))] }),
    suggestedAccountCode: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  private readonly formValue = signal(this.form.getRawValue());
  protected readonly sumOk = computed(() => {
    const v = this.formValue();
    const b = parseMoney(v.taxBase);
    const t = parseMoney(v.vat);
    const g = parseMoney(v.total);
    return b !== null && t !== null && g !== null && totalsConsistent(b, t, g);
  });

  constructor() {
    this.form.valueChanges.subscribe(() => this.formValue.set(this.form.getRawValue()));
    // Keyed on id + OCR presence only: approving patches the document, which must not reset the form/success state.
    const docKey = computed(() => {
      const d = this.doc();
      return d ? `${d.id}:${!!d.ocr}` : '';
    });
    effect(() => {
      docKey();
      if (!this.open()) return;
      const d = untracked(this.doc);
      if (!d?.ocr) return;
      this.submitted.set(false);
      this.approved.set(null);
      const o = d.ocr;
      this.form.reset({
        supplier: o.supplier,
        supplierJib: o.supplierJib,
        invoiceNumber: o.invoiceNumber,
        issueDate: o.issueDate,
        dueDate: o.dueDate,
        taxBase: fmt(o.taxBase),
        vat: fmt(o.vat),
        total: fmt(o.total),
        suggestedAccountCode: o.suggestedAccountCode,
      });
      this.formValue.set(this.form.getRawValue());
    });
  }

  protected conf(key: string): number {
    const o = this.doc()?.ocr;
    return o ? fieldConfidence(o, key) : 0;
  }
  protected isLow(key: string): boolean {
    return this.conf(key) < this.low;
  }
  protected pct(n: number): number {
    return Math.round(n * 100);
  }
  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && (c.touched || this.submitted());
  }

  protected approve(): void {
    const d = this.doc();
    if (!d?.ocr) return;
    this.submitted.set(true);
    if (this.form.invalid || !this.sumOk()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const ocr: OcrResult = {
      ...d.ocr,
      supplier: v.supplier.trim(),
      supplierJib: v.supplierJib,
      invoiceNumber: v.invoiceNumber.trim(),
      issueDate: v.issueDate,
      dueDate: v.dueDate,
      taxBase: parseMoney(v.taxBase) ?? 0,
      vat: parseMoney(v.vat) ?? 0,
      total: parseMoney(v.total) ?? 0,
      suggestedAccountCode: v.suggestedAccountCode,
    };
    const res = this.workflow.approveDocument(d.id, ocr);
    if (!res) return;
    this.approved.set(res.entry);
    this.toast.success('documents.review.approvedToast', { number: res.entry.number });
  }

  protected async reject(requestCopy: boolean): Promise<void> {
    const d = this.doc();
    if (!d) return;
    const ok = await this.confirm.ask({
      titleKey: requestCopy ? 'documents.review.requestCopyConfirmTitle' : 'documents.review.rejectConfirmTitle',
      messageKey: requestCopy ? 'documents.review.requestCopyConfirm' : 'documents.review.rejectConfirm',
      params: { name: d.name },
      confirmKey: requestCopy ? 'documents.review.requestCopy' : 'documents.review.reject',
      danger: !requestCopy,
    });
    if (!ok) return;
    if (requestCopy)
      this.workflow.requestDocument(
        d.clientId,
        this.i18n.t('documents.review.newCopyTitle', { name: d.name }),
        d.category,
        addDays(today(), 5),
      );
    this.store.update('documents', (list) =>
      list.map((x) =>
        x.id === d.id ? { ...x, status: 'archived', tags: [...new Set([...x.tags, this.i18n.t('documents.review.rejectedTag')])] } : x,
      ),
    );
    this.workflow.audit('document.reject', d.name);
    this.toast.info(requestCopy ? 'documents.review.copyRequested' : 'documents.review.rejected');
    this.open.set(false);
  }
}
