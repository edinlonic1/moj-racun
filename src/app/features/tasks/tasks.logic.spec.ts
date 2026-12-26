import { describe, expect, it } from 'vitest';
import { Task } from '../../core/data/models';
import { filterTasks, isOverdue } from './tasks.logic';

const t = (o: Partial<Task>): Task => ({ id: 't', officeId: 'o1', clientId: 'c1', title: 'Izvod', description: '', assigneeId: 'e1', priority: 'low', dueDate: '2026-12-01', status: 'new', checklist: [], comments: [], documentIds: [], history: [], createdAt: '', source: 'manual', ...o });
const base = { scope: 'team' as const, employeeId: 'e1', clientId: '', assigneeId: '', priority: '', source: '', query: '' };

describe('tasks logic', () => {
  it('overdue only when not done and past due', () => {
    expect(isOverdue(t({}), '2026-12-26')).toBe(true);
    expect(isOverdue(t({ status: 'done' }), '2026-12-26')).toBe(false);
    expect(isOverdue(t({ dueDate: '2026-12-26' }), '2026-12-26')).toBe(false);
  });
  it('filters by scope and query', () => {
    const rows = [t({ id: 'a' }), t({ id: 'b', assigneeId: 'e2', title: 'PDV' })];
    expect(filterTasks(rows, { ...base, scope: 'my' }, () => '').map((x) => x.id)).toEqual(['a']);
    expect(filterTasks(rows, { ...base, query: 'pdv' }, () => '').map((x) => x.id)).toEqual(['b']);
  });
});
