import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { today } from '../../core/data/dates';
import { DemoStore, newId, nowIso } from '../../core/data/demo-store';
import { Task, TaskStatus } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { ToastService } from '../../core/ui/ui.services';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { TaskFilter, filterTasks, isOverdue } from './tasks.logic';

/** Filter state + task commands shared by the Kanban, table and calendar views and the detail drawer. */
@Injectable({ providedIn: 'root' })
export class TasksService {
  private readonly data = inject(ScopedData);
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly wf = inject(WorkflowService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  get today(): string {
    return today();
  }
  readonly scope = signal<'my' | 'team'>('team');
  readonly clientId = signal('');
  readonly assigneeId = signal('');
  readonly priority = signal('');
  readonly source = signal('');
  readonly query = signal('');

  readonly all = this.data.tasks;
  readonly filtered = computed(() => {
    const f: TaskFilter = {
      scope: this.scope(),
      employeeId: this.session.employeeId(),
      clientId: this.clientId(),
      assigneeId: this.assigneeId(),
      priority: this.priority(),
      source: this.source(),
      query: this.query(),
    };
    return filterTasks(this.all(), f, (id) => this.data.client(id)?.name ?? '');
  });
  readonly hasFilters = computed(
    () => !!(this.clientId() || this.assigneeId() || this.priority() || this.source() || this.query()),
  );

  clearFilters(): void {
    this.clientId.set('');
    this.assigneeId.set('');
    this.priority.set('');
    this.source.set('');
    this.query.set('');
  }

  overdue(t: Task): boolean {
    return isOverdue(t, this.today);
  }
  task(id: string | null): Task | undefined {
    return id ? this.all().find((t) => t.id === id) : undefined;
  }
  statusLabel(s: TaskStatus): string {
    return this.i18n.t('status.task.' + s);
  }
  i18nT(key: string, params?: Record<string, string>): string {
    return this.i18n.t(key, params);
  }
  clientName(id: string | null): string {
    return this.data.client(id)?.name ?? '';
  }

  setStatus(id: string, status: TaskStatus): void {
    this.wf.setTaskStatus(id, status);
    this.toast.success('tasks.toast.statusSet', { status: this.i18n.t('status.task.' + status) });
  }

  private patchTask(id: string, fn: (t: Task) => Task): void {
    this.store.update('tasks', (l) => l.map((t) => (t.id === id ? fn(t) : t)));
  }
  private hist(t: Task, key: string, params?: Record<string, string>): Task['history'] {
    return [...t.history, { at: nowIso(), actor: this.session.user().name, key, params }];
  }

  update(id: string, patch: Partial<Pick<Task, 'title' | 'description' | 'priority' | 'dueDate' | 'clientId'>>): void {
    this.patchTask(id, (t) => ({ ...t, ...patch }));
  }
  assign(id: string, assigneeId: string): void {
    const name = this.data.employee(assigneeId)?.name ?? '';
    this.patchTask(id, (t) => (t.assigneeId === assigneeId ? t : { ...t, assigneeId, history: this.hist(t, 'assigned', { name }) }));
  }
  toggleCheck(id: string, itemId: string): void {
    this.patchTask(id, (t) => ({ ...t, checklist: t.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)) }));
  }
  addCheck(id: string, label: string): void {
    const l = label.trim();
    if (l) this.patchTask(id, (t) => ({ ...t, checklist: [...t.checklist, { id: newId('ci'), label: l, done: false }] }));
  }
  removeCheck(id: string, itemId: string): void {
    this.patchTask(id, (t) => ({ ...t, checklist: t.checklist.filter((c) => c.id !== itemId) }));
  }
  addComment(id: string, body: string): void {
    const b = body.trim();
    if (!b) return;
    this.patchTask(id, (t) => ({
      ...t,
      comments: [...t.comments, { id: newId('tc'), author: this.session.user().name, body: b, at: nowIso() }],
      history: this.hist(t, 'commented'),
    }));
    this.toast.success('tasks.toast.commented');
  }
  attach(id: string, docId: string): void {
    this.patchTask(id, (t) => (t.documentIds.includes(docId) ? t : { ...t, documentIds: [...t.documentIds, docId] }));
  }
  detach(id: string, docId: string): void {
    this.patchTask(id, (t) => ({ ...t, documentIds: t.documentIds.filter((d) => d !== docId) }));
  }
  addChecklistTo(id: string, labels: string[]): void {
    for (const l of labels) this.addCheck(id, l);
  }
}
