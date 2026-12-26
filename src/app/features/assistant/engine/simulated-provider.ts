import { Injectable, InjectionToken, inject } from '@angular/core';
import { today } from '../../../core/data/dates';
import { ScopedData } from '../../../core/data/scoped-data';
import { formatDate } from '../../../core/data/dates';
import { I18nService } from '../../../core/i18n/i18n.service';
import { formatMoney } from '../../../core/i18n/pipes';
import { BuildEnv, buildAnswer } from './answers';
import { detectIntent } from './intents';
import { AssistantAnswer, AssistantContext, AssistantProvider } from './types';

/** Simulated latency 700–1400 ms so the typing indicator is visible. */
const latency = () => new Promise<void>((r) => setTimeout(r, 700 + Math.floor(Math.random() * 700)));

/**
 * Rule-based stand-in for an LLM: detects the intent from bs/en keywords and answers from the tenant-scoped data.
 * A real provider (Claude behind a backend proxy, tool-calling over the same API) implements AssistantProvider
 * and is bound to ASSISTANT_PROVIDER; the UI does not change.
 */
@Injectable({ providedIn: 'root' })
export class SimulatedAssistantProvider implements AssistantProvider {
  private readonly data = inject(ScopedData);
  private readonly i18n = inject(I18nService);

  async ask(question: string, context: AssistantContext): Promise<AssistantAnswer> {
    await latency();
    const d = this.data;
    const env: BuildEnv = {
      snap: {
        clients: d.clients(),
        documents: d.documents(),
        invoices: d.invoices(),
        tasks: d.tasks(),
        journalEntries: d.journalEntries(),
        timeEntries: d.timeEntries(),
        employees: d.employees(),
        taxDeadlines: d.taxDeadlines(),
        grants: d.grants(),
        activities: d.activities(),
        documentRequests: d.documentRequests(),
      },
      clientId: context.clientId,
      today: today(),
      t: (k, p) => this.i18n.t(k, p),
      text: (v) => this.i18n.text(v),
      money: (c) => formatMoney(c, this.i18n.lang()),
      date: formatDate,
    };
    return buildAnswer(detectIntent(question), env);
  }
}

export const ASSISTANT_PROVIDER = new InjectionToken<AssistantProvider>('AssistantProvider', {
  providedIn: 'root',
  factory: () => inject(SimulatedAssistantProvider),
});
