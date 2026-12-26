import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Action, ROLE_ACTIONS, ROLE_SECTIONS, Section } from '../../core/auth/permissions';
import { SessionService } from '../../core/auth/session.service';
import { DemoStore, newId } from '../../core/data/demo-store';
import { Employee, Role } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { ConfirmService, ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { IconComponent } from '../../shared/ui/icon';
import { AvatarComponent, EmptyStateComponent, ModalComponent, NoticeComponent } from '../../shared/ui/primitives';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { PLANS } from '../admin/plans';

type StaffRole = Employee['role'];
const STAFF_ROLES: StaffRole[] = ['office_owner', 'senior_accountant', 'accountant', 'assistant'];
const ALL_ROLES: Role[] = [...STAFF_ROLES, 'platform_admin', 'client_owner', 'client_employee'];
const COLORS = ['#0f766e', '#7c3aed', '#b45309', '#be185d', '#1d4ed8', '#047857'];

@Component({
  selector: 'app-settings-users',
  imports: [
    ReactiveFormsModule, AvatarComponent, EmptyStateComponent, ModalComponent, NoticeComponent, IconComponent,
    PaginationComponent, SearchInputComponent, SortHeaderComponent, ...I18N_PIPES,
  ],
  template: `
    <section class="card">
      <div class="card-header gap-3 flex-wrap">
        <h2 class="card-title">{{ 'settings.users.title' | t }}</h2>
        <div class="flex items-center gap-2 ml-auto w-full sm:w-auto">
          <app-search-input class="min-w-0 flex-1 sm:flex-none sm:w-56" [placeholder]="'common.search' | t" [value]="table.query()" (valueChange)="table.setQuery($event)" />
          <button type="button" class="btn btn-primary" [disabled]="!canManage()" (click)="openInvite()">
            <app-icon name="user-plus" [size]="15" /> {{ 'settings.users.invite' | t }}
          </button>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="table">
          <thead>
            <tr>
              <th><app-sort-header key="name" [table]="table">{{ 'common.name' | t }}</app-sort-header></th>
              <th><app-sort-header key="email" [table]="table">{{ 'common.email' | t }}</app-sort-header></th>
              <th><app-sort-header key="role" [table]="table">{{ 'settings.users.role' | t }}</app-sort-header></th>
              <th class="text-right">{{ 'common.actions' | t }}</th>
            </tr>
          </thead>
          <tbody>
            @for (e of table.rows(); track e.id) {
              <tr>
                <td>
                  <div class="flex items-center gap-2.5">
                    <app-avatar [name]="e.name" [color]="e.color" />
                    <div class="min-w-0">
                      <div class="font-medium text-fg truncate">{{ e.name }}</div>
                      <div class="text-xs text-muted truncate">{{ e.title }}</div>
                    </div>
                  </div>
                </td>
                <td class="text-muted">{{ e.email }}</td>
                <td>
                  @if (canManage()) {
                    <select class="select !h-8 !w-auto" [value]="e.role" (change)="changeRole(e, $any($event.target).value)" [attr.aria-label]="'settings.users.role' | t">
                      @for (r of staffRoles; track r) { <option [value]="r">{{ 'roles.' + r | t }}</option> }
                    </select>
                  } @else {
                    <span class="badge badge-accent">{{ 'roles.' + e.role | t }}</span>
                  }
                </td>
                <td class="text-right">
                  <button type="button" class="btn btn-ghost btn-sm text-danger" [disabled]="!canManage()" (click)="deactivate(e)">
                    <app-icon name="trash-2" [size]="14" /> {{ 'settings.users.deactivate' | t }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4"><app-empty icon="users" [title]="'common.noResults' | t" /></td></tr>
            }
          </tbody>
        </table>
      </div>
      <app-pagination [page]="table.page()" [pageCount]="table.pageCount()" [total]="table.total()" [pageSize]="table.pageSize()" (pageChange)="table.page.set($event)" />
    </section>

    <section class="card mt-5">
      <div class="card-header">
        <div>
          <h2 class="card-title">{{ 'settings.users.matrixTitle' | t }}</h2>
          <p class="text-xs text-muted mt-0.5">{{ 'settings.users.matrixSubtitle' | t }}</p>
        </div>
      </div>
      <div class="px-5 pt-4"><app-notice tone="warning">{{ 'settings.users.rbacNotice' | t }}</app-notice></div>
      <div class="overflow-x-auto p-2">
        <table class="table">
          <thead>
            <tr>
              <th>{{ 'settings.users.matrixSection' | t }}</th>
              @for (r of allRoles; track r) { <th class="text-center !normal-case">{{ 'roles.' + r | t }}</th> }
            </tr>
          </thead>
          <tbody>
            @for (s of sections; track s) {
              <tr>
                <td class="font-medium">{{ sectionLabel(s) }}</td>
                @for (r of allRoles; track r) {
                  <td class="text-center">
                    @if (sectionAllowed(r, s)) {
                      <app-icon name="check" [size]="15" class="text-success" />
                    } @else { <span class="text-subtle" aria-hidden="true">—</span> }
                  </td>
                }
              </tr>
            }
            <tr class="bg-surface-2"><td [attr.colspan]="allRoles.length + 1" class="text-xs font-semibold uppercase tracking-wide text-muted">{{ 'settings.users.matrixActions' | t }}</td></tr>
            @for (a of actions; track a) {
              <tr>
                <td class="font-medium">{{ 'settings.users.action.' + a | t }}</td>
                @for (r of allRoles; track r) {
                  <td class="text-center">
                    @if (actionAllowed(r, a)) {
                      <app-icon name="check" [size]="15" class="text-success" />
                    } @else { <span class="text-subtle" aria-hidden="true">—</span> }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    <app-modal [(open)]="inviteOpen" [title]="'settings.users.invite' | t" [subtitle]="'settings.users.inviteHint' | t" size="sm">
      <form [formGroup]="form" (ngSubmit)="invite()" id="invite-form" class="space-y-4">
        <div>
          <label class="label" for="iv-name">{{ 'common.name' | t }}</label>
          <input id="iv-name" class="input" formControlName="name" />
          @if (bad('name')) { <p class="field-error">{{ 'common.required' | t }}</p> }
        </div>
        <div>
          <label class="label" for="iv-mail">{{ 'common.email' | t }}</label>
          <input id="iv-mail" class="input" type="email" formControlName="email" />
          @if (bad('email')) { <p class="field-error">{{ 'common.invalidEmail' | t }}</p> }
        </div>
        <div>
          <label class="label" for="iv-role">{{ 'settings.users.role' | t }}</label>
          <select id="iv-role" class="select" formControlName="role">
            @for (r of staffRoles; track r) { <option [value]="r">{{ 'roles.' + r | t }}</option> }
          </select>
        </div>
        <app-notice tone="warning">{{ 'settings.users.inviteSimulated' | t }}</app-notice>
      </form>
      <ng-container footer>
        <button type="button" class="btn btn-secondary" (click)="inviteOpen.set(false)">{{ 'common.cancel' | t }}</button>
        <button type="submit" form="invite-form" class="btn btn-primary">{{ 'settings.users.sendInvite' | t }}</button>
      </ng-container>
    </app-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersTab {
  private readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly workflow = inject(WorkflowService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly staffRoles = STAFF_ROLES;
  protected readonly allRoles = ALL_ROLES;
  protected readonly sections = [...new Set(Object.values(ROLE_SECTIONS).flat())] as Section[];
  protected readonly actions = [...new Set(Object.values(ROLE_ACTIONS).flat())] as Action[];
  protected readonly inviteOpen = signal(false);
  protected readonly canManage = () => this.session.allowed('settings.manage');
  protected readonly form = this.fb.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    role: ['accountant' as StaffRole],
  });
  protected readonly table = createTable(computed(() => this.data.employees()), {
    search: (e) => `${e.name} ${e.email} ${e.title}`,
    sort: { name: (e) => e.name, email: (e) => e.email, role: (e) => this.i18n.t('roles.' + e.role) },
    pageSize: 8,
    initialSort: ['name', 'asc'],
  });

  protected sectionLabel(s: Section): string {
    return this.i18n.t(s === 'portal' ? 'settings.users.portalSection' : 'nav.' + s);
  }
  protected sectionAllowed = (r: Role, s: Section) => ROLE_SECTIONS[r].includes(s);
  protected actionAllowed = (r: Role, a: Action) => ROLE_ACTIONS[r].includes(a);
  protected bad(n: 'name' | 'email'): boolean {
    const c = this.form.controls[n];
    return c.invalid && (c.touched || c.dirty);
  }

  protected openInvite(): void {
    this.form.reset({ name: '', email: '', role: 'accountant' });
    this.inviteOpen.set(true);
  }

  protected invite(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const limit = PLANS[this.session.office().plan].limits.employees;
    if (limit !== null && this.data.employees().length >= limit) {
      this.toast.error('settings.users.limitReached');
      return;
    }
    const v = this.form.getRawValue();
    const emp: Employee = {
      id: newId('e'),
      officeId: this.session.officeId(),
      name: v.name.trim(),
      title: this.i18n.t('roles.' + v.role),
      role: v.role,
      email: v.email.trim(),
      phone: '',
      hourlyRate: 0,
      color: COLORS[this.data.employees().length % COLORS.length],
    };
    this.store.update('employees', (l) => [...l, emp]);
    this.workflow.audit('user.invite', `${emp.name} (${emp.role})`);
    this.inviteOpen.set(false);
    this.toast.success('settings.users.invited', { email: emp.email });
  }

  protected changeRole(e: Employee, role: StaffRole): void {
    if (role === e.role) return;
    this.store.patch((s) => ({
      employees: s.employees.map((x) => (x.id === e.id ? { ...x, role } : x)),
      users: s.users.map((u) => (u.employeeId === e.id ? { ...u, role } : u)),
    }));
    this.workflow.audit('user.role', `${e.name}: ${e.role} -> ${role}`);
    this.toast.success('settings.users.roleChanged', { name: e.name, role: this.i18n.t('roles.' + role) });
  }

  protected async deactivate(e: Employee): Promise<void> {
    const state = this.store.state();
    if (e.id === this.session.employeeId()) {
      this.toast.error('settings.users.cannotSelf');
      return;
    }
    // shortcut: no soft-delete flag in the model; removal is blocked while the employee still owns work
    const inUse = state.tasks.some((t) => t.assigneeId === e.id && t.status !== 'done') || state.clients.some((c) => c.accountantId === e.id);
    if (inUse) {
      this.toast.error('settings.users.inUse', { name: e.name });
      return;
    }
    const ok = await this.confirm.ask({
      titleKey: 'settings.users.deactivateTitle',
      messageKey: 'settings.users.deactivateMessage',
      params: { name: e.name },
      confirmKey: 'settings.users.deactivate',
      danger: true,
    });
    if (!ok) return;
    // Remove the login too, so the demo role switcher no longer offers the person.
    this.store.patch((st) => ({
      employees: st.employees.filter((x) => x.id !== e.id),
      users: st.users.filter((u) => u.employeeId !== e.id),
    }));
    this.workflow.audit('user.deactivate', e.name);
    this.toast.success('settings.users.deactivated', { name: e.name });
  }
}
