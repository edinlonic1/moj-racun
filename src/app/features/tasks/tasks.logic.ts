import { IsoDate, Task, TaskStatus } from '../../core/data/models';

export const TASK_STATUSES: TaskStatus[] = ['new', 'in_progress', 'waiting_client', 'review', 'done'];
export const PRIORITIES: Task['priority'][] = ['low', 'medium', 'high', 'urgent'];
export const SOURCES: Task['source'][] = ['manual', 'automation', 'request', 'deadline'];

export function isOverdue(t: Pick<Task, 'dueDate' | 'status'>, today: IsoDate): boolean {
  return t.status !== 'done' && t.dueDate < today;
}

export interface TaskFilter {
  scope: 'my' | 'team';
  employeeId: string | null;
  clientId: string;
  assigneeId: string;
  priority: string;
  source: string;
  query: string;
}

export function filterTasks(tasks: readonly Task[], f: TaskFilter, clientName: (id: string | null) => string): Task[] {
  const q = f.query.trim().toLowerCase();
  return tasks.filter(
    (t) =>
      (f.scope === 'team' || !f.employeeId || t.assigneeId === f.employeeId) &&
      (!f.clientId || t.clientId === f.clientId) &&
      (!f.assigneeId || t.assigneeId === f.assigneeId) &&
      (!f.priority || t.priority === f.priority) &&
      (!f.source || t.source === f.source) &&
      (!q || (t.title + ' ' + clientName(t.clientId)).toLowerCase().includes(q)),
  );
}

export const PRIORITY_RANK: Record<Task['priority'], number> = { low: 0, medium: 1, high: 2, urgent: 3 };
