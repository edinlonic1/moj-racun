import { addDays, daysBetween, lastMonths, monthOf } from '../../../core/data/dates';
import { matchesForClient } from '../../../core/data/grant-matching';
import { monthlyPnl, profitAndLoss } from '../../../core/data/ledger';
import {
  Activity, Cents, Client, DocumentFile, Employee, Grant, Invoice, JournalEntry, LocalizedText,
  Task, TaxDeadline, TimeEntry, DocumentRequest, IsoDate,
} from '../../../core/data/models';
import { AssistantAnswer, Block, Intent, Ref, TableRow } from './types';

export interface Snapshot {
  clients: Client[];
  documents: DocumentFile[];
  invoices: Invoice[];
  tasks: Task[];
  journalEntries: JournalEntry[];
  timeEntries: TimeEntry[];
  employees: Employee[];
  taxDeadlines: TaxDeadline[];
  grants: Grant[];
  activities: Activity[];
  documentRequests: DocumentRequest[];
}

export interface BuildEnv {
  snap: Snapshot;
  clientId: string | null;
  today: IsoDate;
  t: (key: string, params?: Record<string, string | number>) => string;
  text: (v: LocalizedText) => string;
  money: (c: Cents) => string;
  date: (d: string) => string;
}

const TOP = 8;
const NOT_PROCESSED: DocumentFile['status'][] = ['uploaded', 'processing', 'review'];

const p = (text: string): Block => ({ type: 'text', text });
const clientRef = (c: Client): Ref => ({ kind: 'client', label: c.name, meta: c.city, link: `/clients/${c.id}` });

export function buildAnswer(intent: Intent, env: BuildEnv): AssistantAnswer {
  const blocks = BUILDERS[intent](env);
  return { intent, blocks };
}

function scope(env: BuildEnv): Client[] {
  const active = env.snap.clients.filter((c) => c.status !== 'archived');
  return env.clientId ? active.filter((c) => c.id === env.clientId) : active;
}
const name = (env: BuildEnv, id: string | null) => env.snap.clients.find((c) => c.id === id)?.name ?? '—';

const BUILDERS: Record<Intent, (env: BuildEnv) => Block[]> = {
  missing_documents(env) {
    const month = monthOf(env.today);
    const rows = scope(env)
      .map((c) => {
        const docs = env.snap.documents.filter((d) => d.clientId === c.id);
        const inMonth = docs.filter((d) => d.uploadedAt.startsWith(month));
        const last = docs.map((d) => d.uploadedAt).sort().pop();
        const open = env.snap.documentRequests.filter((r) => r.clientId === c.id && r.status === 'open').length;
        return { c, inMonth: inMonth.length, last, open };
      })
      .filter((r) => r.inMonth === 0);
    if (!rows.length) return [p(env.t('assistant.a.missingDocs.none'))];
    const top = rows.slice(0, TOP);
    return [
      p(env.t('assistant.a.missingDocs.intro', { n: rows.length, month: month.slice(5) + '/' + month.slice(0, 4) })),
      {
        type: 'table',
        columns: [
          { label: env.t('common.client') },
          { label: env.t('assistant.a.col.lastUpload') },
          { label: env.t('assistant.a.col.openRequests'), right: true },
        ],
        rows: top.map((r): TableRow => ({ cells: [r.c.name, r.last ? env.date(r.last.slice(0, 10)) : '—', String(r.open)], link: `/clients/${r.c.id}` })),
      },
      {
        type: 'actions',
        items: [
          { kind: 'requestDocuments', icon: 'inbox', label: env.t('assistant.action.requestDocs', { n: Math.min(rows.length, 5) }), clientIds: rows.slice(0, 5).map((r) => r.c.id), title: env.t('assistant.a.missingDocs.requestTitle'), category: 'bank_statement' },
          { kind: 'createTask', icon: 'list-checks', label: env.t('assistant.action.reminderTask'), title: env.t('assistant.a.missingDocs.taskTitle'), description: env.t('assistant.a.missingDocs.taskDesc', { n: rows.length }), clientId: null },
        ],
      },
    ];
  },

  overdue_tasks(env) {
    const ids = new Set(scope(env).map((c) => c.id));
    const list = env.snap.tasks
      .filter((t) => t.status !== 'done' && t.dueDate < env.today && (!env.clientId ? true : t.clientId !== null && ids.has(t.clientId)))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (!list.length) return [p(env.t('assistant.a.overdue.none'))];
    const top = list.slice(0, TOP);
    const emp = (id: string) => env.snap.employees.find((e) => e.id === id)?.name ?? '—';
    return [
      p(env.t('assistant.a.overdue.intro', { n: list.length })),
      {
        type: 'table',
        columns: [
          { label: env.t('assistant.a.col.task') },
          { label: env.t('common.client') },
          { label: env.t('common.assignee') },
          { label: env.t('assistant.a.col.daysLate'), right: true },
        ],
        rows: top.map((t) => ({ cells: [t.title, name(env, t.clientId), emp(t.assigneeId), String(daysBetween(t.dueDate, env.today))], link: `/tasks?open=${t.id}` })),
      },
      { type: 'refs', items: top.slice(0, 4).map((t) => ({ kind: 'task', label: t.title, meta: env.date(t.dueDate), link: `/tasks?open=${t.id}` })) },
      {
        type: 'actions',
        items: [
          { kind: 'navigate', icon: 'list-checks', label: env.t('assistant.action.openTasks'), link: '/tasks' },
          { kind: 'createTask', icon: 'alarm-clock', label: env.t('assistant.action.reminderTask'), title: env.t('assistant.a.overdue.taskTitle'), description: env.t('assistant.a.overdue.taskDesc', { n: list.length }), clientId: null },
        ],
      },
    ];
  },

  unprocessed(env) {
    const rows = scope(env)
      .map((c) => ({
        c,
        docs: env.snap.documents.filter((d) => d.clientId === c.id && NOT_PROCESSED.includes(d.status)).length,
        invs: env.snap.invoices.filter((i) => i.clientId === c.id && i.status === 'draft').length,
      }))
      .filter((r) => r.docs + r.invs > 0)
      .sort((a, b) => b.docs + b.invs - (a.docs + a.invs));
    if (!rows.length) return [p(env.t('assistant.a.unprocessed.none'))];
    const total = rows.reduce((s, r) => s + r.docs + r.invs, 0);
    return [
      p(env.t('assistant.a.unprocessed.intro', { n: total, client: rows[0].c.name })),
      {
        type: 'table',
        columns: [
          { label: env.t('common.client') },
          { label: env.t('assistant.a.col.docs'), right: true },
          { label: env.t('assistant.a.col.draftInvoices'), right: true },
        ],
        rows: rows.slice(0, TOP).map((r) => ({ cells: [r.c.name, String(r.docs), String(r.invs)], link: `/clients/${r.c.id}` })),
      },
      { type: 'actions', items: [{ kind: 'navigate', icon: 'folder-open', label: env.t('assistant.action.openDocuments'), link: '/documents' }] },
    ];
  },

  financial_summary(env) {
    const months = lastMonths(6, env.today);
    const range = [`${months[0]}-01`, `${months[5]}-31`] as const;
    if (!env.clientId) {
      const rows = scope(env)
        .map((c) => ({ c, pl: profitAndLoss(env.snap.journalEntries.filter((j) => j.clientId === c.id), ...range) }))
        .filter((r) => r.pl.revenue > 0)
        .sort((a, b) => b.pl.revenue - a.pl.revenue)
        .slice(0, TOP);
      return [
        p(env.t('assistant.a.fin.pickClient')),
        {
          type: 'table',
          columns: [
            { label: env.t('common.client') },
            { label: env.t('assistant.a.col.revenue'), right: true },
            { label: env.t('assistant.a.col.profit'), right: true },
          ],
          rows: rows.map((r) => ({ cells: [r.c.name, env.money(r.pl.revenue), env.money(r.pl.profit)], link: `/clients/${r.c.id}` })),
        },
      ];
    }
    const client = env.snap.clients.find((c) => c.id === env.clientId);
    if (!client) return [p(env.t('assistant.a.fin.pickClient'))];
    const entries = env.snap.journalEntries.filter((j) => j.clientId === client.id);
    const total = profitAndLoss(entries, ...range);
    const trend = monthlyPnl(entries, months);
    const recent = trend.slice(3).reduce((s, m) => s + m.revenue, 0);
    const prior = trend.slice(0, 3).reduce((s, m) => s + m.revenue, 0);
    const change = prior > 0 ? Math.round(((recent - prior) / prior) * 100) : 0;
    const margin = total.revenue > 0 ? Math.round((total.profit / total.revenue) * 100) : 0;
    return [
      p(env.t('assistant.a.fin.intro', { client: client.name, revenue: env.money(total.revenue), expenses: env.money(total.expenses), profit: env.money(total.profit), margin })),
      p(env.t(change >= 0 ? 'assistant.a.fin.trendUp' : 'assistant.a.fin.trendDown', { n: Math.abs(change) })),
      {
        type: 'table',
        columns: [
          { label: env.t('common.period') },
          { label: env.t('assistant.a.col.revenue'), right: true },
          { label: env.t('assistant.a.col.expenses'), right: true },
          { label: env.t('assistant.a.col.profit'), right: true },
        ],
        rows: trend.map((m) => ({ cells: [m.month, env.money(m.revenue), env.money(m.expenses), env.money(m.profit)] })),
      },
      { type: 'refs', items: [clientRef(client)] },
      { type: 'actions', items: [{ kind: 'navigate', icon: 'bar-chart-3', label: env.t('assistant.action.openReports'), link: '/reports' }] },
    ];
  },

  grants(env) {
    const clients = scope(env);
    const pairs = clients
      .flatMap((c) => matchesForClient(env.snap.grants, c, env.today).filter((m) => m.eligible).map((m) => ({ c, m })))
      .sort((a, b) => b.m.score - a.m.score)
      .slice(0, TOP);
    if (!pairs.length) return [p(env.t('assistant.a.grants.none'))];
    const title = (id: string) => {
      const g = env.snap.grants.find((x) => x.id === id);
      return g ? env.text(g.title) : id;
    };
    const dl = (id: string) => env.snap.grants.find((x) => x.id === id)?.deadline ?? '';
    const amt = (id: string) => env.snap.grants.find((x) => x.id === id)?.amountMax ?? 0;
    return [
      p(env.t(env.clientId ? 'assistant.a.grants.introClient' : 'assistant.a.grants.introOffice', { n: pairs.length, client: clients[0]?.name ?? '' })),
      {
        type: 'table',
        columns: [
          { label: env.t('assistant.a.col.grant') },
          ...(env.clientId ? [] : [{ label: env.t('common.client') }]),
          { label: env.t('assistant.a.col.match'), right: true },
          { label: env.t('grants.deadline') },
          { label: env.t('assistant.a.col.upTo'), right: true },
        ],
        rows: pairs.map(({ c, m }) => ({
          cells: [title(m.grantId), ...(env.clientId ? [] : [c.name]), `${m.score}%`, env.date(dl(m.grantId)), env.money(amt(m.grantId))],
          link: `/grants/${m.grantId}`,
        })),
      },
      { type: 'refs', items: pairs.slice(0, 3).map(({ m }) => ({ kind: 'grant', label: title(m.grantId), meta: `${m.score}%`, link: `/grants/${m.grantId}` })) },
      { type: 'actions', items: [{ kind: 'navigate', icon: 'gift', label: env.t('assistant.action.openGrants'), link: env.clientId ? `/grants?client=${env.clientId}` : '/grants' }] },
    ];
  },

  tax_deadlines(env) {
    const ids = new Set(scope(env).map((c) => c.id));
    const horizon = addDays(env.today, 30);
    const list = env.snap.taxDeadlines
      .filter((d) => d.status !== 'submitted' && ids.has(d.clientId) && d.dueDate <= horizon)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (!list.length) return [p(env.t('assistant.a.tax.none'))];
    const overdue = list.filter((d) => d.dueDate < env.today).length;
    return [
      p(env.t('assistant.a.tax.intro', { n: list.length, overdue })),
      {
        type: 'table',
        columns: [
          { label: env.t('assistant.a.col.obligation') },
          { label: env.t('common.client') },
          { label: env.t('common.dueDate') },
          { label: env.t('assistant.a.col.daysLeft'), right: true },
        ],
        rows: list.slice(0, TOP + 2).map((d) => ({
          cells: [env.t('enums.obligation.' + d.type), name(env, d.clientId), env.date(d.dueDate), String(daysBetween(env.today, d.dueDate))],
          link: '/tax/calendar',
        })),
      },
      {
        type: 'actions',
        items: [
          { kind: 'navigate', icon: 'calendar-days', label: env.t('assistant.action.openTaxCalendar'), link: '/tax/calendar' },
          { kind: 'createTask', icon: 'alarm-clock', label: env.t('assistant.action.reminderTask'), title: env.t('assistant.a.tax.taskTitle'), description: env.t('assistant.a.tax.taskDesc', { n: list.length }), clientId: null },
        ],
      },
    ];
  },

  least_profitable(env) {
    const since = addDays(env.today, -90);
    const rate = new Map(env.snap.employees.map((e) => [e.id, e.hourlyRate]));
    const rows = scope(env)
      .map((c) => {
        const entries = env.snap.timeEntries.filter((t) => t.clientId === c.id && t.date >= since);
        const hours = entries.reduce((s, t) => s + t.hours, 0);
        const cost = Math.round(entries.reduce((s, t) => s + t.hours * (rate.get(t.employeeId) ?? 0), 0));
        const fee = c.monthlyFee * 3;
        return { c, hours, cost, fee, margin: fee - cost, pct: fee > 0 ? Math.round(((fee - cost) / fee) * 100) : 0 };
      })
      .filter((r) => r.fee > 0)
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 6);
    if (!rows.length) return [p(env.t('assistant.a.profit.none'))];
    return [
      p(env.t('assistant.a.profit.intro', { client: rows[0].c.name, pct: rows[0].pct })),
      {
        type: 'table',
        columns: [
          { label: env.t('common.client') },
          { label: env.t('assistant.a.col.fee3m'), right: true },
          { label: env.t('assistant.a.col.hours'), right: true },
          { label: env.t('assistant.a.col.cost'), right: true },
          { label: env.t('assistant.a.col.marginPct'), right: true },
        ],
        rows: rows.map((r) => ({ cells: [r.c.name, env.money(r.fee), String(Math.round(r.hours * 10) / 10), env.money(r.cost), `${r.pct}%`], link: `/clients/${r.c.id}` })),
      },
      p(env.t('assistant.a.profit.note')),
      { type: 'refs', items: rows.slice(0, 3).map((r) => clientRef(r.c)) },
    ];
  },

  recent_activity(env) {
    const ids = new Set(scope(env).map((c) => c.id));
    const list = env.snap.activities
      .filter((a) => !env.clientId || (a.clientId && ids.has(a.clientId)))
      .sort((a, b) => b.at.localeCompare(a.at));
    if (!list.length) return [p(env.t('assistant.a.activity.none'))];
    const lines = list.slice(0, 8).map((a) => `- ${env.t('activity.' + a.type, a.params)}`);
    const count = (type: Activity['type']) => list.filter((a) => a.type === type).length;
    return [
      p(env.t('assistant.a.activity.intro', { docs: count('document_uploaded'), invoices: count('invoice_received') + count('invoice_issued'), tasks: count('task_completed') })),
      p(lines.join('\n')),
      { type: 'actions', items: [{ kind: 'navigate', icon: 'layout-dashboard', label: env.t('assistant.action.openDashboard'), link: '/dashboard' }] },
    ];
  },

  unknown(env) {
    return [
      p(env.t('assistant.a.unknown.intro')),
      p(['missing_documents', 'overdue_tasks', 'unprocessed', 'financial_summary', 'grants', 'tax_deadlines', 'least_profitable', 'recent_activity'].map((i) => `- ${env.t('assistant.prompts.' + i)}`).join('\n')),
    ];
  },
};
