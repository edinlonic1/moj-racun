import { describe, expect, it } from 'vitest';
import { createSeed } from '../../../core/data/seed/seed';
import { BuildEnv, buildAnswer } from './answers';
import { detectIntent } from './intents';

describe('assistant intent detection', () => {
  const cases: [string, string][] = [
    ["Which clients haven't submitted documents this month?", 'missing_documents'],
    ['Koji klijenti nisu dostavili dokumente ovaj mjesec?', 'missing_documents'],
    ['Show overdue tasks', 'overdue_tasks'],
    ['Prikaži zadatke koji kasne', 'overdue_tasks'],
    ['Which clients have the most unprocessed invoices/documents?', 'unprocessed'],
    ['Koji klijenti imaju najviše neobrađenih faktura/dokumenata?', 'unprocessed'],
    ['Summarize client financial performance', 'financial_summary'],
    ['Sažmi finansijsko poslovanje klijenta', 'financial_summary'],
    ['Find relevant grants for client', 'grants'],
    ['Pronađi relevantne poticaje za klijenta', 'grants'],
    ['What are the upcoming tax deadlines?', 'tax_deadlines'],
    ['Koji su nadolazeći poreski rokovi?', 'tax_deadlines'],
    ['Who are the least profitable clients?', 'least_profitable'],
    ['Koji su najmanje profitabilni klijenti?', 'least_profitable'],
    ['Summarize recent accounting activity', 'recent_activity'],
    ['Sažmi nedavne računovodstvene aktivnosti', 'recent_activity'],
    ['hello there', 'unknown'],
  ];
  it.each(cases)('%s -> %s', (q, intent) => expect(detectIntent(q)).toBe(intent));
});

describe('assistant answers', () => {
  const s = createSeed(new Date('2026-12-26T10:00:00Z'));
  const env = (clientId: string | null): BuildEnv => ({
    snap: { ...s, clients: s.clients.filter((c) => c.officeId === 'o1') },
    clientId,
    today: '2026-12-26',
    t: (k, p) => (p ? `${k}:${JSON.stringify(p)}` : k),
    text: (v) => v.en,
    money: (c) => String(c / 100),
    date: (d) => d,
  });

  it('lists overdue tasks only when they are open and past due', () => {
    const a = buildAnswer('overdue_tasks', env(null));
    const expected = s.tasks.filter((t) => t.officeId === 'o1' && t.status !== 'done' && t.dueDate < '2026-12-26').length;
    if (expected === 0) return expect(a.blocks[0].type).toBe('text');
    const table = a.blocks.find((b) => b.type === 'table');
    expect(table?.type === 'table' && table.rows.length).toBe(Math.min(expected, 8));
  });

  it('answers grants for one client with eligible matches only and links to grants', () => {
    const a = buildAnswer('grants', env('c01'));
    const table = a.blocks.find((b) => b.type === 'table');
    if (table?.type === 'table') expect(table.rows.every((r) => r.link?.startsWith('/grants/'))).toBe(true);
    expect(a.blocks.at(-1)?.type).toBe('actions');
  });

  it('unknown intent lists capabilities', () => {
    const a = buildAnswer('unknown', env(null));
    expect(a.blocks).toHaveLength(2);
  });
});
