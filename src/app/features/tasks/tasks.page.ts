import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
import { addMonths } from '../../core/data/dates';
import { Task, TaskStatus } from '../../core/data/models';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { DropdownComponent } from '../../shared/ui/dropdown';
import { IconComponent } from '../../shared/ui/icon';
import { AvatarComponent, EmptyStateComponent, PageHeaderComponent } from '../../shared/ui/primitives';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { PaginationComponent, SearchInputComponent, SortHeaderComponent, createTable } from '../../shared/ui/table';
import { monthGrid, monthTitle, weekdayShort, weekDays } from '../calendar/calendar-logic';
import { PRIORITIES, PRIORITY_RANK, SOURCES, TASK_STATUSES } from './tasks.logic';
import { TasksService } from './tasks.service';
import { TaskCreateDrawer } from './task-create.drawer';
import { TaskDetailDrawer } from './task-detail.drawer';

type View = 'kanban' | 'table' | 'calendar';

@Component({
  selector: 'app-tasks-page',
  imports: [
    ...I18N_PIPES,
    RouterLink,
    IconComponent,
    DropdownComponent,
    AvatarComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
    PaginationComponent,
    SearchInputComponent,
    SortHeaderComponent,
    TaskCreateDrawer,
    TaskDetailDrawer,
  ],
  templateUrl: './tasks.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TasksPage {
  protected readonly ts = inject(TasksService);
  protected readonly data = inject(ScopedData);
  protected readonly session = inject(SessionService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly qp = toSignal(this.route.queryParamMap);

  protected readonly views: View[] = ['kanban', 'table', 'calendar'];
  protected readonly statuses = TASK_STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly sources = SOURCES;
  protected readonly view = signal<View>('kanban');
  protected readonly createOpen = signal(false);
  protected readonly openId = signal<string | null>(null);
  protected readonly dragOver = signal<TaskStatus | null>(null);
  protected readonly calAnchor = signal(this.ts.today);

  protected readonly columns = computed(() =>
    TASK_STATUSES.map((status) => ({
      status,
      tasks: this.ts
        .filtered()
        .filter((t) => t.status === status)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]),
    })),
  );

  protected readonly table = createTable<Task>(this.ts.filtered, {
    search: (t) => t.title + ' ' + this.ts.clientName(t.clientId),
    pageSize: 12,
    initialSort: ['due', 'asc'],
    sort: {
      title: (t) => t.title,
      client: (t) => this.ts.clientName(t.clientId),
      assignee: (t) => this.data.employee(t.assigneeId)?.name ?? '',
      priority: (t) => PRIORITY_RANK[t.priority],
      due: (t) => t.dueDate,
      status: (t) => TASK_STATUSES.indexOf(t.status),
    },
  });

  protected readonly calGrid = computed(() => monthGrid(this.calAnchor()));
  protected readonly calTitle = computed(() => monthTitle(this.calAnchor(), this.i18n.lang()));
  protected readonly calHeader = computed(() => weekDays('2026-01-05').map((d) => weekdayShort(d, this.i18n.lang())));
  protected readonly byDue = computed(() => {
    const m = new Map<string, Task[]>();
    for (const t of this.ts.filtered()) m.set(t.dueDate, [...(m.get(t.dueDate) ?? []), t]);
    return m;
  });

  constructor() {
    effect(() => this.openId.set(this.qp()?.get('open') ?? null));
  }

  protected open(id: string): void {
    this.router.navigate([], { queryParams: { open: id }, queryParamsHandling: 'merge' });
  }
  protected closeDetail(): void {
    this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge' });
  }

  protected moveCal(d: 1 | -1): void {
    this.calAnchor.update((a) => addMonths(a, d));
  }

  protected onDragStart(ev: DragEvent, id: string): void {
    ev.dataTransfer?.setData('text/plain', id);
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
  }
  protected onDrop(ev: DragEvent, status: TaskStatus): void {
    ev.preventDefault();
    this.dragOver.set(null);
    const id = ev.dataTransfer?.getData('text/plain');
    if (id) this.ts.setStatus(id, status);
  }
  protected allowDrop(ev: DragEvent, status: TaskStatus): void {
    ev.preventDefault();
    this.dragOver.set(status);
  }
  protected doneCount(t: Task): number {
    return t.checklist.filter((c) => c.done).length;
  }
}
