import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { newId, nowIso } from '../../core/data/demo-store';
import { Block } from './engine/types';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  /** user text */
  text?: string;
  /** assistant answer, already in the language it was asked in */
  blocks?: Block[];
  at: string;
}
export interface Conversation {
  id: string;
  officeId: string;
  title: string;
  clientId: string | null;
  messages: ChatMessage[];
  updatedAt: string;
}

const KEY = 'mojracun.assistant.conversations';
const MAX_CONVERSATIONS = 30;
const MAX_MESSAGES = 80;

/** Chat history persisted in localStorage under its own key (separate from the demo dataset). */
@Injectable({ providedIn: 'root' })
export class ConversationStore {
  private readonly session = inject(SessionService);
  private readonly all = signal<Conversation[]>(this.load());
  /** Only the active office's conversations (tenant boundary). */
  readonly list = computed(() =>
    this.all()
      .filter((c) => c.officeId === this.session.officeId())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.all()));
      } catch {
        // storage full: history is best-effort
      }
    });
  }

  create(clientId: string | null, title = ''): Conversation {
    const c: Conversation = { id: newId('cv'), officeId: this.session.officeId(), title, clientId, messages: [], updatedAt: nowIso() };
    this.all.update((l) => [c, ...l].slice(0, MAX_CONVERSATIONS));
    return c;
  }
  append(id: string, msg: Omit<ChatMessage, 'id' | 'at'>): ChatMessage {
    const m: ChatMessage = { id: newId('m'), at: nowIso(), ...msg };
    this.patch(id, (c) => ({
      ...c,
      title: c.title || (m.text ?? '').slice(0, 48),
      messages: [...c.messages, m].slice(-MAX_MESSAGES),
    }));
    return m;
  }
  setClient(id: string, clientId: string | null): void {
    this.patch(id, (c) => ({ ...c, clientId }));
  }
  remove(id: string): void {
    this.all.update((l) => l.filter((c) => c.id !== id));
  }

  private patch(id: string, fn: (c: Conversation) => Conversation): void {
    this.all.update((l) => l.map((c) => (c.id === id ? { ...fn(c), updatedAt: nowIso() } : c)));
  }
  private load(): Conversation[] {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as Conversation[]) : [];
    } catch {
      return [];
    }
  }
}
