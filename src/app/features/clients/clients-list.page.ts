import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore } from '../../core/data/demo-store';
import { Client, ClientStatus } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import {
  AvatarComponent,
  EmptyStateComponent,
  PageHeaderComponent,
} from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import {
  PaginationComponent,
  SearchInputComponent,
  SortHeaderComponent,
  createTable,
} from '../../shared/ui/table';
import { ClientFormDrawer, INDUSTRIES } from './client-form.drawer';

const STATUSES: ClientStatus[] = ['active', 'onboarding', 'suspended', 'archived'];

@Component({
  selector: 'app-clients-list-page',
  imports: [
    ...I18N_PIPES,
    RouterLink,
    IconComponent,
    AvatarComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    ClientFormDrawer,
  ],
  templateUrl: './clients-list.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClientsListPage {
  protected readonly data = inject(ScopedData);
  protected readonly session = inject(SessionService);
  private readonly store = inject(DemoStore);
  private readonly workflow = inject(WorkflowService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly statuses = STATUSES;
  protected readonly industries = INDUSTRIES;
  protected readonly status = signal<ClientStatus | ''>('');
  protected readonly industry = signal('');
  protected readonly accountant = signal('');
  protected readonly vat = signal<'' | 'yes' | 'no'>('');
  protected readonly mine = signal(false);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<Client | null>(null);

  protected readonly openTasks = computed(() => {
    const m = new Map<string, number>();
    for (const t of this.data.tasks())
      if (t.clientId && t.status !== 'done') m.set(t.clientId, (m.get(t.clientId) ?? 0) + 1);
    return m;
  });

  protected readonly counts = computed(() => {
    const m: Record<string, number> = {};
    for (const c of this.data.clients()) m[c.status] = (m[c.status] ?? 0) + 1;
    return m;
  });

  private readonly rows = computed(() => {
    const st = this.status();
    const ind = this.industry();
    const acc = this.accountant();
    const vat = this.vat();
    const me = this.session.employeeId();
    return this.data.clients().filter(
      (c) =>
        // archived clients are only shown when explicitly filtered
        (st ? c.status === st : c.status !== 'archived') &&
        (!ind || c.industry === ind) &&
        (!acc || c.accountantId === acc) &&
        (!vat || (vat === 'yes') === (c.vatNumber !== null)) &&
        (!this.mine() || c.accountantId === me),
    );
  });

  protected readonly table = createTable(this.rows, {
    pageSize: 12,
    initialSort: ['name', 'asc'],
    search: (c) =>
      [c.name, c.jib, c.vatNumber ?? '', c.city, c.contactPerson, c.email, c.phone].join(' '),
    sort: {
      name: (c) => c.name,
      industry: (c) => this.i18n.t('enums.industry.' + c.industry),
      city: (c) => c.city,
      fee: (c) => c.monthlyFee,
      accountant: (c) => this.data.employee(c.accountantId)?.name ?? '',
      status: (c) => c.status,
      tasks: (c) => this.openTasks().get(c.id) ?? 0,
    },
  });

  protected readonly filtersActive = computed(
    () => !!(this.status() || this.industry() || this.accountant() || this.vat() || this.mine() || this.table.query()),
  );

  protected setStatus(s: ClientStatus | ''): void {
    this.status.set(this.status() === s ? '' : s);
    this.table.page.set(1);
  }

  protected set(sig: { set(v: string): void }, v: string): void {
    sig.set(v);
    this.table.page.set(1);
  }

  protected toggleMine(): void {
    this.mine.update((m) => !m);
    this.table.page.set(1);
  }

  protected clear(): void {
    this.status.set('');
    this.industry.set('');
    this.accountant.set('');
    this.vat.set('');
    this.mine.set(false);
    this.table.setQuery('');
  }

  protected add(): void {
    this.editing.set(null);
    this.drawerOpen.set(true);
  }
  protected edit(c: Client): void {
    this.editing.set(c);
    this.drawerOpen.set(true);
  }

  protected async archive(c: Client): Promise<void> {
    const ok = await this.confirm.ask({
      titleKey: 'clients.archiveConfirm.title',
      messageKey: 'clients.archiveConfirm.message',
      params: { name: c.name },
      confirmKey: 'common.archive',
      danger: true,
    });
    if (!ok) return;
    this.setArchived(c, true);
  }

  protected restore(c: Client): void {
    this.setArchived(c, false);
  }

  private setArchived(c: Client, archived: boolean): void {
    this.store.update('clients', (list) =>
      list.map((x) => (x.id === c.id ? { ...x, status: archived ? 'archived' : 'active' } : x)),
    );
    this.workflow.audit(archived ? 'client.archive' : 'client.restore', c.name);
    this.toast.success(archived ? 'clients.toast.archived' : 'clients.toast.restored', { name: c.name });
  }
}
