import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { addDays, daysBetween, lastMonths, monthName, today } from '../../core/data/dates';
import { DemoStore, newId, nowIso } from '../../core/data/demo-store';
import { matchesForClient, grantStatus } from '../../core/data/grant-matching';
import { monthlyPnl, profitAndLoss } from '../../core/data/ledger';
import {
  Client,
  DocumentCategory,
  InvoiceKind,
  TaskPriority,
  TaskStatus,
} from '../../core/data/models';
import { invoiceTotals } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES, formatMoney } from '../../core/i18n/pipes';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { CHARTS, Series } from '../../shared/charts/charts';
import { IconComponent } from '../../shared/ui/icon';
import { AvatarComponent, EmptyStateComponent, ModalComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import {
  PaginationComponent,
  SearchInputComponent,
  SortHeaderComponent,
  createTable,
} from '../../shared/ui/table';
import { ClientFinancialsModal } from './client-financials.modal';
import { ClientFormDrawer } from './client-form.drawer';

export type ClientTab =
  | 'overview'
  | 'accounting'
  | 'documents'
  | 'invoices'
  | 'transactions'
  | 'tasks'
  | 'employees'
  | 'grants'
  | 'communication'
  | 'contracts'
  | 'history';
const TABS: ClientTab[] = [
  'overview',
  'accounting',
  'documents',
  'invoices',
  'transactions',
  'tasks',
  'employees',
  'grants',
  'communication',
  'contracts',
  'history',
];
const DOC_CATEGORIES: DocumentCategory[] = [
  'purchase_invoice',
  'sales_invoice',
  'bank_statement',
  'contract',
  'payroll',
  'tax',
  'registration',
  'grant_application',
  'other',
];
const TASK_STATUSES: TaskStatus[] = ['new', 'in_progress', 'waiting_client', 'review', 'done'];
const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

@Component({
  selector: 'app-client-detail-page',
  imports: [
    ...I18N_PIPES,
    ...CHARTS,
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    AvatarComponent,
    EmptyStateComponent,
    ModalComponent,
    StatusBadgeComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    ClientFormDrawer,
    ClientFinancialsModal,
  ],
  templateUrl: './client-detail.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClientDetailPage {
  protected readonly data = inject(ScopedData);
  protected readonly session = inject(SessionService);
  private readonly store = inject(DemoStore);
  private readonly workflow = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Grants tab only when MojPoticaj is in the office's plan. */
  protected readonly tabs = computed(() => TABS.filter((t) => t !== 'grants' || this.session.can('grants')));
  protected readonly docCategories = DOC_CATEGORIES;
  protected readonly taskStatuses = TASK_STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly todayIso = today();

  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: '',
  });
  protected readonly tab = toSignal(
    this.route.queryParamMap.pipe(
      map((p) => {
        const t = p.get('tab') as ClientTab | null;
        return t && TABS.includes(t) ? t : 'overview';
      }),
    ),
    { initialValue: 'overview' as ClientTab },
  );
  protected readonly client = computed(() => this.data.client(this.id()));
  protected readonly accountant = computed(() => this.data.employee(this.client()?.accountantId));

  protected readonly editOpen = signal(false);
  protected readonly taskOpen = signal(false);
  protected readonly requestOpen = signal(false);
  protected readonly financeOpen = signal(false);

  protected setTab(t: ClientTab): void {
    void this.router.navigate([], { queryParams: { tab: t }, replaceUrl: true });
  }

  // ---------- Accounting ----------
  private readonly entries = computed(() =>
    this.data.journalEntries().filter((j) => j.clientId === this.id()),
  );
  protected readonly pnl = computed(() =>
    profitAndLoss(this.entries(), today().slice(0, 4) + '-01-01', today()),
  );
  protected readonly margin = computed(() => {
    const p = this.pnl();
    return p.revenue ? Math.round((p.profit / p.revenue) * 1000) / 10 : null;
  });
  private readonly months = lastMonths(12);
  protected readonly monthLabels = computed(() =>
    this.months.map((m) => monthName(m, this.i18n.lang(), true)),
  );
  protected readonly pnlSeries = computed<Series[]>(() => {
    const rows = monthlyPnl(this.entries(), this.months);
    return [
      { name: this.i18n.t('clients.detail.revenue'), values: rows.map((r) => r.revenue / 100) },
      {
        name: this.i18n.t('clients.detail.expenses'),
        slot: 4,
        values: rows.map((r) => r.expenses / 100),
      },
    ];
  });
  protected readonly fmtMoney = (v: number) => formatMoney(v * 100, this.i18n.lang());
  protected readonly fmtCompact = (v: number) =>
    formatMoney(v * 100, this.i18n.lang(), 'BAM', true);
  protected readonly recentEntries = computed(() =>
    this.entries()
      .filter((e) => e.status === 'posted')
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8)
      .map((e) => ({ ...e, total: e.lines.reduce((s, l) => s + l.debit, 0) })),
  );

  // ---------- Documents ----------
  private readonly docs = computed(() =>
    this.data.documents().filter((d) => d.clientId === this.id()),
  );
  protected readonly docTable = createTable(this.docs, {
    pageSize: 8,
    initialSort: ['date', 'desc'],
    search: (d) => d.name,
    sort: { name: (d) => d.name, date: (d) => d.uploadedAt, status: (d) => d.status },
  });

  protected upload(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const c = this.client();
    if (!c) return;
    for (const f of Array.from(input.files ?? [])) {
      this.workflow.uploadDocument({
        clientId: c.id,
        name: f.name,
        sizeKb: Math.max(1, Math.round(f.size / 1024)),
        mime: f.type || 'application/octet-stream',
        source: 'office',
        blobUrl: URL.createObjectURL(f),
      });
      this.toast.success('clients.toast.uploaded', { name: f.name });
    }
    input.value = '';
  }

  // ---------- Invoices ----------
  protected readonly invoiceKind = signal<InvoiceKind>('sales');
  private readonly invoiceRows = computed(() =>
    this.data
      .invoices()
      .filter((i) => i.clientId === this.id() && i.kind === this.invoiceKind())
      .map((i) => ({
        ...i,
        gross: invoiceTotals(i.lines).gross,
        partner: this.data.partnerName(i.partnerId),
      })),
  );
  protected readonly invoiceTable = createTable(this.invoiceRows, {
    pageSize: 8,
    initialSort: ['issue', 'desc'],
    search: (i) => i.number + ' ' + i.partner,
    sort: {
      number: (i) => i.number,
      partner: (i) => i.partner,
      issue: (i) => i.issueDate,
      due: (i) => i.dueDate,
      gross: (i) => i.gross,
      status: (i) => i.status,
    },
  });
  protected readonly invoiceSummary = computed(() => {
    const all = this.data.invoices().filter((i) => i.clientId === this.id());
    const open = (k: InvoiceKind) =>
      all
        .filter((i) => i.kind === k && ['issued', 'partially_paid', 'overdue'].includes(i.status))
        .reduce((s, i) => s + invoiceTotals(i.lines).gross - i.paidAmount, 0);
    return { receivable: open('sales'), payable: open('purchase') };
  });
  protected setInvoiceKind(k: InvoiceKind): void {
    this.invoiceKind.set(k);
    this.invoiceTable.page.set(1);
  }

  // ---------- Transactions ----------
  private readonly txRows = computed(() =>
    this.data.bankTransactions().filter((t) => t.clientId === this.id()),
  );
  protected readonly txTable = createTable(this.txRows, {
    pageSize: 10,
    initialSort: ['date', 'desc'],
    search: (t) => t.description + ' ' + t.counterparty + ' ' + t.reference,
    sort: {
      date: (t) => t.date,
      counterparty: (t) => t.counterparty,
      amount: (t) => t.amount,
      status: (t) => t.status,
    },
  });

  // ---------- Tasks ----------
  protected readonly tasks = computed(() =>
    this.data
      .tasks()
      .filter((t) => t.clientId === this.id())
      .sort(
        (a, b) =>
          Number(a.status === 'done') - Number(b.status === 'done') ||
          a.dueDate.localeCompare(b.dueDate),
      ),
  );
  protected readonly openTasks = computed(() => this.tasks().filter((t) => t.status !== 'done'));
  protected readonly taskForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    assigneeId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    priority: new FormControl<TaskPriority>('medium', { nonNullable: true }),
    dueDate: new FormControl(addDays(today(), 7), {
      nonNullable: true,
      validators: [Validators.required],
    }),
    description: new FormControl('', { nonNullable: true }),
  });
  protected readonly requestForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    category: new FormControl<DocumentCategory>('purchase_invoice', { nonNullable: true }),
    dueDate: new FormControl(addDays(today(), 5), {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });
  protected readonly formSubmitted = signal(false);

  protected openTaskModal(): void {
    this.formSubmitted.set(false);
    this.taskForm.reset({
      title: '',
      description: '',
      priority: 'medium',
      dueDate: addDays(today(), 7),
      assigneeId: this.client()?.accountantId ?? '',
    });
    this.taskOpen.set(true);
  }
  protected openRequestModal(): void {
    this.formSubmitted.set(false);
    this.requestForm.reset({
      title: '',
      category: 'purchase_invoice',
      dueDate: addDays(today(), 5),
    });
    this.requestOpen.set(true);
  }
  protected saveTask(): void {
    this.formSubmitted.set(true);
    const c = this.client();
    if (this.taskForm.invalid || !c) return;
    const v = this.taskForm.getRawValue();
    this.workflow.createTask({ ...v, clientId: c.id, source: 'manual' });
    this.toast.success('clients.toast.taskCreated');
    this.taskOpen.set(false);
  }
  protected saveRequest(): void {
    this.formSubmitted.set(true);
    const c = this.client();
    if (this.requestForm.invalid || !c) return;
    const v = this.requestForm.getRawValue();
    this.workflow.requestDocument(c.id, v.title, v.category, v.dueDate);
    this.toast.success('clients.toast.requested', { name: c.contactPerson });
    this.requestOpen.set(false);
  }
  protected setTaskStatus(id: string, status: string): void {
    this.workflow.setTaskStatus(id, status as TaskStatus);
    this.toast.success('clients.toast.taskStatus');
  }
  protected invalid(g: FormGroup, name: string): boolean {
    const c = g.get(name);
    return !!c && c.invalid && (c.touched || this.formSubmitted());
  }
  protected portalHint(c: Client): void {
    this.toast.info('clients.portalHint', { name: c.contactPerson });
  }

  // ---------- Employees / contracts / history ----------
  protected readonly clientEmployees = computed(() =>
    this.data.clientEmployees().filter((e) => e.clientId === this.id()),
  );
  protected readonly contracts = computed(() =>
    this.data.contracts().filter((c) => c.clientId === this.id()),
  );
  protected readonly history = computed(() =>
    this.data
      .activities()
      .filter((a) => a.clientId === this.id())
      .map((a) => ({ ...a, text: this.i18n.t('activity.' + a.type, a.params) })),
  );

  // ---------- Deadlines ----------
  protected readonly deadlines = computed(() =>
    this.data
      .taxDeadlines()
      .filter((d) => d.clientId === this.id() && d.status !== 'submitted')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 5)
      .map((d) => ({ ...d, left: daysBetween(today(), d.dueDate) })),
  );

  // ---------- Grants ----------
  protected readonly matches = computed(() => {
    const c = this.client();
    if (!c) return [];
    const grants = this.data.grants();
    return matchesForClient(grants, c, today())
      .slice(0, 6)
      .map((m) => {
        const grant = grants.find((g) => g.id === m.grantId)!;
        return { ...m, grant, state: grantStatus(grant, today()) };
      });
  });

  // ---------- Communication ----------
  protected readonly messages = computed(() =>
    this.data
      .messages()
      .filter((m) => m.clientId === this.id())
      .sort((a, b) => a.at.localeCompare(b.at)),
  );
  protected readonly draft = signal('');
  protected sendMessage(): void {
    const c = this.client();
    const body = this.draft().trim();
    if (!c || !body) return;
    this.store.update('messages', (list) => [
      ...list,
      {
        id: newId('m'),
        clientId: c.id,
        from: 'office',
        authorName: this.session.user().name,
        body,
        at: nowIso(),
        read: false,
      },
    ]);
    this.draft.set('');
    this.toast.success('clients.toast.messageSent', { name: c.contactPerson });
  }
}
