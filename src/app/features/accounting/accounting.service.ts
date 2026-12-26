import { Injectable, inject } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { today } from '../../core/data/dates';
import { DemoStore, newId, nowIso } from '../../core/data/demo-store';
import {
  Account,
  IsoDate,
  JournalEntry,
  JournalLine,
} from '../../core/data/models';
import { WorkflowService } from '../../core/workflows/workflow.service';
import {
  EntryError,
  buildReversal,
  canReverse,
  isBlankLine,
  nextEntryNumber,
  validateEntry,
} from './accounting.logic';

export interface EntryInput {
  id?: string;
  clientId: string;
  date: IsoDate;
  description: string;
  lines: JournalLine[];
  source?: JournalEntry['source'];
}

/** Accounting commands. Production: API endpoints with the same names. */
@Injectable({ providedIn: 'root' })
export class AccountingService {
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly workflow = inject(WorkflowService);

  private author(): string {
    return this.session.employeeId() ?? this.session.user().id;
  }

  validate(lines: JournalLine[]): EntryError[] {
    return validateEntry(lines, this.store.state().accounts);
  }

  /** Create or update a DRAFT entry (blank lines are dropped). */
  saveDraft(input: EntryInput): JournalEntry {
    const lines = input.lines.filter((l) => !isBlankLine(l));
    const existing = input.id
      ? this.store.state().journalEntries.find((e) => e.id === input.id)
      : undefined;
    if (existing && existing.status !== 'draft') return existing;
    const entry: JournalEntry = existing
      ? { ...existing, date: input.date, description: input.description, lines }
      : {
          id: newId('je'),
          clientId: input.clientId,
          number: nextEntryNumber(
            this.store.state().journalEntries,
            input.clientId,
            input.date.slice(0, 4),
          ),
          date: input.date,
          description: input.description,
          source: input.source ?? { type: 'manual' },
          status: 'draft',
          lines,
          createdBy: this.author(),
          createdAt: nowIso(),
        };
    this.store.update('journalEntries', (list) =>
      existing ? list.map((e) => (e.id === entry.id ? entry : e)) : [...list, entry],
    );
    return entry;
  }

  /** Validate and post a draft. Returns the errors (entry untouched) or [] on success. */
  post(id: string): EntryError[] {
    const entry = this.store.state().journalEntries.find((e) => e.id === id);
    if (!entry || entry.status !== 'draft' || !this.session.allowed('journal.post')) return ['minLines'];
    const errors = this.validate(entry.lines);
    if (errors.length) return errors;
    const all = this.store.state().journalEntries;
    const yearOk = entry.number.startsWith(`NK-${entry.date.slice(0, 4)}-`);
    const number = yearOk
      ? entry.number
      : nextEntryNumber(all, entry.clientId, entry.date.slice(0, 4));
    this.store.update('journalEntries', (list) =>
      list.map((e) =>
        e.id === id ? { ...e, number, status: 'posted', postedAt: nowIso() } : e,
      ),
    );
    this.workflow.logActivity('entry_posted', entry.clientId, { count: '1' });
    this.workflow.audit('journal.post', entry.number);
    return [];
  }

  /** Create an already-posted entry (used by invoicing, banking, cash, payroll, assets). Zero lines are dropped. */
  postEntry(input: Omit<EntryInput, 'id'> & { source: JournalEntry['source'] }): JournalEntry {
    const lines = input.lines.filter((l) => l.debit !== 0 || l.credit !== 0);
    const errors = validateEntry(lines, this.store.state().accounts);
    // A generated entry that does not balance is a programming error: never post it silently.
    if (errors.length) throw new Error(`Invalid generated journal entry (${errors.join(', ')}): ${input.description}`);
    const entry: JournalEntry = {
      id: newId('je'),
      clientId: input.clientId,
      number: nextEntryNumber(
        this.store.state().journalEntries,
        input.clientId,
        input.date.slice(0, 4),
      ),
      date: input.date,
      description: input.description,
      source: input.source,
      status: 'posted',
      lines,
      createdBy: this.author(),
      createdAt: nowIso(),
      postedAt: nowIso(),
    };
    this.store.update('journalEntries', (list) => [...list, entry]);
    return entry;
  }

  deleteDraft(id: string): void {
    this.store.update('journalEntries', (list) =>
      list.filter((e) => !(e.id === id && e.status === 'draft')),
    );
  }

  /** Storno: new posted entry with swapped sides, original marked reversed. */
  reverse(id: string): JournalEntry | null {
    const orig = this.store.state().journalEntries.find((e) => e.id === id);
    if (!orig || !canReverse(orig) || !this.session.allowed('journal.reverse')) return null;
    const date = today();
    const rev = buildReversal(
      orig,
      newId('je'),
      nextEntryNumber(this.store.state().journalEntries, orig.clientId, date.slice(0, 4)),
      date,
      this.author(),
      nowIso(),
    );
    this.store.update('journalEntries', (list) => [
      ...list.map((e) =>
        e.id === id ? { ...e, status: 'reversed' as const, reversedById: rev.id } : e,
      ),
      rev,
    ]);
    this.workflow.audit('journal.reverse', orig.number);
    return rev;
  }

  // ---------- Chart of accounts (shared reference data in the demo) ----------

  addAccount(code: string, parentCode: string, name: { bs: string; en: string }): Account | null {
    const accounts = this.store.state().accounts;
    const parent = accounts.find((a) => a.code === parentCode);
    if (!parent || accounts.some((a) => a.code === code)) return null;
    const acc: Account = {
      code,
      name,
      type: parent.type,
      nature: parent.nature,
      parentCode,
      active: true,
      postable: true,
    };
    this.store.update('accounts', (list) => [...list, acc].sort((a, b) => a.code.localeCompare(b.code)));
    this.workflow.audit('account.add', code);
    return acc;
  }

  updateAccount(code: string, patch: Partial<Pick<Account, 'name' | 'active'>>): void {
    this.store.update('accounts', (list) => list.map((a) => (a.code === code ? { ...a, ...patch } : a)));
  }

}
