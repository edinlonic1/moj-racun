import { Injectable, computed, inject } from '@angular/core';
import { today } from '../../core/data/dates';
import { ScopedData } from '../../core/data/scoped-data';
import { I18nService } from '../../core/i18n/i18n.service';
import { IN_PROGRESS } from '../grants/grants.service';
import { payrollDate } from './calendar-logic';

export type EventType = 'tax' | 'task' | 'grant' | 'payroll';
export type EventTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';

export interface CalEvent {
  id: string;
  date: string;
  type: EventType;
  title: string;
  subtitle: string;
  tone: EventTone;
  /** Domain/value of the status badge shown in the popover. */
  status?: { domain: string; value: string };
  employeeId: string | null;
  link: string;
  linkParams?: Record<string, string>;
}

export const EVENT_TYPES: EventType[] = ['tax', 'task', 'grant', 'payroll'];

/** Read model of everything that has a date: tax deadlines, task due dates, grant deadlines, payroll. */
@Injectable({ providedIn: 'root' })
export class CalendarService {
  private readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);

  readonly events = computed<CalEvent[]>(() => {
    const now = today();
    const name = (id: string | null) => this.data.client(id)?.name ?? '';
    const out: CalEvent[] = [];

    for (const d of this.data.taxDeadlines()) {
      const overdue = d.status !== 'submitted' && d.dueDate < now;
      out.push({
        id: 'tax-' + d.id,
        date: d.dueDate,
        type: 'tax',
        title: this.i18n.t('enums.obligation.' + d.type),
        subtitle: `${name(d.clientId)} · ${d.period}`,
        tone: overdue ? 'danger' : d.status === 'submitted' ? 'success' : d.status === 'in_progress' ? 'info' : 'neutral',
        status: { domain: 'deadline', value: overdue ? 'overdue' : d.status },
        employeeId: d.responsibleId,
        link: '/tax/calendar',
      });
    }
    for (const t of this.data.tasks()) {
      if (t.status === 'done') continue;
      out.push({
        id: 'task-' + t.id,
        date: t.dueDate,
        type: 'task',
        title: t.title,
        subtitle: name(t.clientId),
        tone: t.dueDate < now ? 'danger' : t.priority === 'urgent' || t.priority === 'high' ? 'warning' : 'accent',
        status: { domain: 'task', value: t.dueDate < now ? 'overdue' : t.status },
        employeeId: t.assigneeId,
        link: '/tasks',
        linkParams: { open: t.id },
      });
    }
    const grants = new Map(this.data.grants().map((g) => [g.id, g]));
    for (const a of this.data.grantApplications()) {
      const g = grants.get(a.grantId);
      if (!g || !IN_PROGRESS.includes(a.status)) continue;
      out.push({
        id: 'grant-' + a.id,
        date: g.deadline,
        type: 'grant',
        title: this.i18n.text(g.title),
        subtitle: name(a.clientId),
        tone: g.deadline < now ? 'neutral' : 'warning',
        status: { domain: 'application', value: a.status },
        employeeId: a.assigneeId,
        link: '/grants',
      });
    }
    for (const r of this.data.payrollRuns()) {
      out.push({
        id: 'pay-' + r.id,
        date: payrollDate(r.period),
        type: 'payroll',
        title: this.i18n.t('calendar.payrollEvent', { period: r.period }),
        subtitle: name(r.clientId),
        tone: r.status === 'paid' ? 'success' : 'info',
        status: { domain: 'payroll', value: r.status },
        employeeId: this.data.client(r.clientId)?.accountantId ?? null,
        link: '/payroll/runs',
      });
    }
    return out;
  });
}

/** Literal class names so Tailwind generates them. */
export const TONE_CLASS: Record<EventTone, string> = {
  neutral: 'bg-surface-3 text-muted',
  accent: 'bg-accent-soft text-accent',
  info: 'bg-info-soft text-info',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};
