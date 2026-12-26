import { DocumentCategory } from '../../../core/data/models';

export type Intent =
  | 'missing_documents'
  | 'overdue_tasks'
  | 'unprocessed'
  | 'financial_summary'
  | 'grants'
  | 'tax_deadlines'
  | 'least_profitable'
  | 'recent_activity'
  | 'unknown';

export interface AssistantContext {
  /** null = whole office. */
  clientId: string | null;
}

export interface TableRow {
  cells: string[];
  /** Optional router link for the first cell. */
  link?: string;
}
export interface Ref {
  kind: 'client' | 'document' | 'task' | 'grant';
  label: string;
  meta?: string;
  link: string;
}

export type ActionSuggestion =
  | { kind: 'navigate'; label: string; icon: string; link: string }
  | { kind: 'createTask'; label: string; icon: string; title: string; description: string; clientId: string | null }
  | { kind: 'requestDocuments'; label: string; icon: string; clientIds: string[]; title: string; category: DocumentCategory };

export type Block =
  /** markdown-lite: **bold**, "- " list items. */
  | { type: 'text'; text: string }
  | { type: 'table'; columns: { label: string; right?: boolean }[]; rows: TableRow[] }
  | { type: 'refs'; items: Ref[] }
  | { type: 'actions'; items: ActionSuggestion[] };

export interface AssistantAnswer {
  intent: Intent;
  blocks: Block[];
}

/**
 * Plug-in point for a real model. A production provider would call a backend proxy
 * (e.g. Claude with tool-calling over the same tenant-scoped data API) and map the result to blocks.
 */
export interface AssistantProvider {
  ask(question: string, context: AssistantContext): Promise<AssistantAnswer>;
}
