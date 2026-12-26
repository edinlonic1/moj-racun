import { Injectable, inject } from '@angular/core';
import { SessionService } from '../auth/session.service';
import { addDays, today } from '../data/dates';
import { DemoStore, newId, nowIso } from '../data/demo-store';
import {
  Activity,
  ActivityType,
  AppNotification,
  DocumentCategory,
  DocumentFile,
  DocumentRequest,
  Invoice,
  JournalEntry,
  OcrResult,
  Partner,
  Task,
  TaskStatus,
} from '../data/models';
import { categorize, mockOcr } from './mock-ocr';
import { nextEntryNumber } from '../data/ledger';
import { invoiceTotals } from '../data/money';

export interface UploadInput {
  clientId: string;
  name: string;
  sizeKb: number;
  mime: string;
  category?: DocumentCategory;
  source: DocumentFile['source'];
  /** Object URL for in-session preview of real uploaded files. */
  blobUrl?: string;
  requestId?: string;
}

/** Simulated processing delay so the OCR step is visible in demos. */
export const OCR_DELAY_MS = 1800;

/**
 * Cross-module business workflows. Features call these instead of mutating several collections themselves,
 * so the dashboard, tasks, portal, documents and notifications stay consistent.
 * Production: these become API commands (with the same names) on the .NET backend.
 */
@Injectable({ providedIn: 'root' })
export class WorkflowService {
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  /** In-memory previews for files uploaded in this browser session (not persisted). */
  readonly blobUrls = new Map<string, string>();

  private actorName(): string {
    return this.session.user().name;
  }

  private officeOf(clientId: string): string {
    return (
      this.store.state().clients.find((c) => c.id === clientId)?.officeId ?? this.session.officeId()
    );
  }

  private clientName(clientId: string): string {
    return this.store.state().clients.find((c) => c.id === clientId)?.name ?? '';
  }

  logActivity(type: ActivityType, clientId: string | null, params: Record<string, string>): void {
    const a: Activity = {
      id: newId('a'),
      officeId: clientId ? this.officeOf(clientId) : this.session.officeId(),
      clientId,
      type,
      params: { client: clientId ? this.clientName(clientId) : '', ...params },
      at: nowIso(),
      actor: this.actorName(),
    };
    this.store.update('activities', (list) => [a, ...list].slice(0, 300));
  }

  /** clientId null = notify accounting office staff; otherwise the client's portal users. */
  notify(
    audienceClientId: string | null,
    key: string,
    params: Record<string, string>,
    link: string | null,
    officeId?: string,
  ): void {
    const n: AppNotification = {
      id: newId('n'),
      officeId:
        officeId ?? (audienceClientId ? this.officeOf(audienceClientId) : this.session.officeId()),
      clientId: audienceClientId,
      key,
      params,
      link,
      at: nowIso(),
      read: false,
    };
    this.store.update('notifications', (list) => [n, ...list]);
  }

  audit(action: string, target: string): void {
    this.store.update('audit', (list) =>
      [
        {
          id: newId('au'),
          officeId: this.session.officeId(),
          at: nowIso(),
          userId: this.session.user().id,
          action,
          target,
        },
        ...list,
      ].slice(0, 500),
    );
  }

  // ---------- Documents ----------

  /**
   * Upload -> auto-categorize -> (purchase invoices) simulated OCR -> review queue.
   * Automation rule au1: a purchase invoice creates a review task for the client's accountant.
   */
  uploadDocument(input: UploadInput): DocumentFile {
    const category = input.category ?? categorize(input.name);
    const isInvoice = category === 'purchase_invoice';
    const at = nowIso();
    const doc: DocumentFile = {
      id: newId('doc'),
      officeId: this.officeOf(input.clientId),
      clientId: input.clientId,
      name: input.name,
      category,
      mime: input.mime,
      sizeKb: input.sizeKb,
      uploadedAt: at,
      uploadedBy: this.actorName(),
      source: input.source,
      status: isInvoice ? 'processing' : 'uploaded',
      tags: [],
      versions: [{ version: 1, at, by: this.actorName(), note: 'Original', sizeKb: input.sizeKb }],
      access: category === 'payroll' ? 'restricted' : 'shared_with_client',
      requestId: input.requestId,
    };
    if (input.blobUrl) this.blobUrls.set(doc.id, input.blobUrl);
    this.store.update('documents', (list) => [doc, ...list]);
    this.logActivity('document_uploaded', input.clientId, { name: input.name });

    if (isInvoice) {
      setTimeout(() => this.completeOcr(doc.id), OCR_DELAY_MS);
      const rule = this.store
        .state()
        .automations.find((a) => a.id === 'au1' && a.officeId === doc.officeId);
      if (rule?.enabled) {
        const client = this.store.state().clients.find((c) => c.id === input.clientId);
        if (client) {
          const task = this.createTask({
            clientId: client.id,
            title: `Pregled i knjiženje: ${input.name}`,
            description: 'Automatski kreirano pravilom „Nova ulazna faktura → zadatak računovođi”.',
            assigneeId: client.accountantId,
            priority: 'medium',
            dueDate: addDays(today(), 3),
            source: 'automation',
            documentIds: [doc.id],
          });
          this.store.update('automations', (list) =>
            list.map((a) => (a.id === rule.id ? { ...a, runs: a.runs + 1 } : a)),
          );
          this.notify(null, 'taskAssigned', { task: task.title }, '/tasks', doc.officeId);
        }
      }
    }
    return doc;
  }

  private completeOcr(docId: string): void {
    this.store.update('documents', (list) =>
      list.map((d) =>
        d.id === docId && d.status === 'processing'
          ? { ...d, status: 'review', ocr: mockOcr(d.name) }
          : d,
      ),
    );
  }

  /** Re-run simulated OCR for a document (e.g. after a new version). */
  runOcr(docId: string): void {
    this.store.update('documents', (list) =>
      list.map((d) => (d.id === docId ? { ...d, status: 'processing' } : d)),
    );
    setTimeout(() => this.completeOcr(docId), OCR_DELAY_MS);
  }

  /**
   * Accountant approves reviewed OCR data: creates the purchase invoice and a DRAFT journal entry
   * (D expense / D input VAT / C supplier). Posting stays a separate, explicit step in Accounting.
   */
  approveDocument(docId: string, ocr: OcrResult): { entry: JournalEntry; invoice: Invoice } | null {
    const s = this.store.state();
    const doc = s.documents.find((d) => d.id === docId);
    // Guard: approving twice would duplicate the purchase invoice and journal entry.
    if (!doc || doc.status === 'approved' || doc.status === 'archived') return null;
    if (!this.session.allowed('document.approve')) return null;
    let partner = s.partners.find(
      (p) => p.clientId === doc.clientId && p.kind === 'supplier' && p.name === ocr.supplier,
    );
    const newPartners: Partner[] = [];
    if (!partner) {
      partner = {
        id: newId('p'),
        clientId: doc.clientId,
        name: ocr.supplier,
        kind: 'supplier',
        jib: ocr.supplierJib,
        city: '',
        email: '',
      };
      newPartners.push(partner);
    }
    // Invoice first: the journal entry is built from its totals so invoice, VAT recap and 4320 agree to the cent.
    const invoiceLines = [
      {
        description: doc.name,
        quantity: 1,
        unitPrice: ocr.taxBase,
        vatRate: ocr.taxBase ? Math.round((ocr.vat / ocr.taxBase) * 100) : 0,
        discountPct: 0,
      },
    ];
    const totals = invoiceTotals(invoiceLines);
    const entry: JournalEntry = {
      id: newId('je'),
      clientId: doc.clientId,
      number: nextEntryNumber(s.journalEntries, doc.clientId, ocr.issueDate.slice(0, 4)),
      date: ocr.issueDate,
      description: `Ulazna faktura ${ocr.invoiceNumber} – ${ocr.supplier}`,
      source: { type: 'document', id: doc.id },
      status: 'draft',
      lines: [
        {
          accountCode: ocr.suggestedAccountCode,
          debit: totals.net,
          credit: 0,
          description: ocr.supplier,
        },
        ...(totals.vat
          ? [{ accountCode: '2700', debit: totals.vat, credit: 0, description: 'Ulazni PDV' }]
          : []),
        { accountCode: '4320', debit: 0, credit: totals.gross, description: ocr.supplier },
      ],
      createdBy: this.session.employeeId() ?? this.session.user().id,
      createdAt: nowIso(),
    };
    const invoice: Invoice = {
      id: newId('inv'),
      clientId: doc.clientId,
      kind: 'purchase',
      number: ocr.invoiceNumber,
      partnerId: partner.id,
      issueDate: ocr.issueDate,
      dueDate: ocr.dueDate,
      currency: ocr.currency,
      lines: invoiceLines,
      status: 'issued',
      paidAmount: 0,
      journalEntryId: entry.id,
      documentId: doc.id,
      note: '',
    };
    this.store.patch((st) => ({
      partners: [...st.partners, ...newPartners],
      journalEntries: [...st.journalEntries, entry],
      invoices: [...st.invoices, invoice],
      documents: st.documents.map((d) =>
        d.id === docId ? { ...d, status: 'approved', ocr, journalEntryId: entry.id } : d,
      ),
      tasks: st.tasks.map((t) =>
        t.documentIds.includes(docId) && t.status !== 'done'
          ? this.withStatus(t, 'review', 'documentApproved')
          : t,
      ),
    }));
    this.logActivity('invoice_received', doc.clientId, { partner: ocr.supplier });
    this.audit('document.approve', doc.name);
    return { entry, invoice };
  }

  // ---------- Tasks ----------

  createTask(
    input: Pick<
      Task,
      'clientId' | 'title' | 'description' | 'assigneeId' | 'priority' | 'dueDate' | 'source'
    > & { documentIds?: string[] },
  ): Task {
    const at = nowIso();
    const task: Task = {
      id: newId('t'),
      officeId: input.clientId ? this.officeOf(input.clientId) : this.session.officeId(),
      clientId: input.clientId,
      title: input.title,
      description: input.description,
      assigneeId: input.assigneeId,
      priority: input.priority,
      dueDate: input.dueDate,
      status: input.source === 'request' ? 'waiting_client' : 'new',
      checklist: [],
      comments: [],
      documentIds: input.documentIds ?? [],
      history: [
        {
          at,
          actor: this.actorName(),
          key: input.source === 'automation' ? 'createdByAutomation' : 'created',
        },
      ],
      createdAt: at,
      source: input.source,
    };
    this.store.update('tasks', (list) => [task, ...list]);
    return task;
  }

  setTaskStatus(taskId: string, status: TaskStatus): void {
    const task = this.store.state().tasks.find((t) => t.id === taskId);
    if (!task || task.status === status) return;
    this.store.update('tasks', (list) =>
      list.map((t) => (t.id === taskId ? this.withStatus(t, status, 'statusChanged') : t)),
    );
    if (status === 'done') this.logActivity('task_completed', task.clientId, { task: task.title });
  }

  private withStatus(t: Task, status: TaskStatus, key: string): Task {
    return {
      ...t,
      status,
      history: [...t.history, { at: nowIso(), actor: this.actorName(), key, params: { status } }],
    };
  }

  // ---------- Document requests (office <-> portal) ----------

  requestDocument(
    clientId: string,
    title: string,
    category: DocumentCategory,
    dueDate: string,
  ): DocumentRequest {
    const client = this.store.state().clients.find((c) => c.id === clientId)!;
    const task = this.createTask({
      clientId,
      title,
      description: `Zahtjev klijentu: ${title}`,
      assigneeId: client.accountantId,
      priority: 'high',
      dueDate,
      source: 'request',
    });
    const req: DocumentRequest = {
      id: newId('rq'),
      clientId,
      taskId: task.id,
      title,
      category,
      requestedAt: nowIso(),
      dueDate,
      requestedById: this.session.employeeId() ?? 'e1',
      status: 'open',
    };
    this.store.update('documentRequests', (list) => [req, ...list]);
    this.store.update('tasks', (list) =>
      list.map((t) =>
        t.id === task.id
          ? {
              ...t,
              history: [
                ...t.history,
                { at: nowIso(), actor: this.actorName(), key: 'requestSent' },
              ],
            }
          : t,
      ),
    );
    this.notify(clientId, 'portal.documentRequested', { title }, '/portal/requests');
    this.audit('document.request', `${client.name}: ${title}`);
    return req;
  }

  /** Client uploads the requested file in the portal: request fulfilled, task moves to review, office notified. */
  fulfillRequest(
    requestId: string,
    file: Omit<UploadInput, 'clientId' | 'source' | 'requestId' | 'category'>,
  ): DocumentFile | null {
    const req = this.store.state().documentRequests.find((r) => r.id === requestId);
    if (!req || req.status !== 'open') return null;
    const doc = this.uploadDocument({
      ...file,
      clientId: req.clientId,
      source: 'portal',
      category: req.category,
      requestId,
    });
    this.store.patch((st) => ({
      documentRequests: st.documentRequests.map((r) =>
        r.id === requestId ? { ...r, status: 'fulfilled', documentId: doc.id } : r,
      ),
      tasks: st.tasks.map((t) =>
        t.id === req.taskId
          ? {
              ...this.withStatus(t, 'review', 'clientUploaded'),
              documentIds: [...t.documentIds, doc.id],
            }
          : t,
      ),
    }));
    this.notify(
      null,
      'requestFulfilled',
      { client: this.clientName(req.clientId), title: req.title },
      '/tasks',
      this.officeOf(req.clientId),
    );
    this.logActivity('request_fulfilled', req.clientId, { title: req.title });
    return doc;
  }

  markNotificationsRead(ids: string[]): void {
    const set = new Set(ids);
    this.store.update('notifications', (list) =>
      list.map((n) => (set.has(n.id) ? { ...n, read: true } : n)),
    );
  }
}
