import { Injectable, inject } from '@angular/core';
import { DemoStore, newId } from '../../core/data/demo-store';
import { TaxDeadline } from '../../core/data/models';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { SessionService } from '../../core/auth/session.service';
import { vatDueDate } from './tax.logic';

@Injectable({ providedIn: 'root' })
export class TaxService {
  private readonly store = inject(DemoStore);
  private readonly workflow = inject(WorkflowService);
  private readonly session = inject(SessionService);

  setStatus(ids: readonly string[], status: TaxDeadline['status']): void {
    const set = new Set(ids);
    this.store.update('taxDeadlines', (l) => l.map((d) => (set.has(d.id) ? { ...d, status } : d)));
    this.workflow.audit('tax.status', `${ids.length} → ${status}`);
  }

  setResponsible(id: string, responsibleId: string): void {
    this.store.update('taxDeadlines', (l) => l.map((d) => (d.id === id ? { ...d, responsibleId } : d)));
  }

  /** Update (or create) the PDV deadline of a client/period. */
  setVatStatus(clientId: string, period: string, responsibleId: string, status: TaxDeadline['status']): void {
    const existing = this.store
      .state()
      .taxDeadlines.find((d) => d.clientId === clientId && d.type === 'pdv_return' && d.period === period);
    if (existing) this.setStatus([existing.id], status);
    else {
      this.store.update('taxDeadlines', (l) => [
        ...l,
        {
          id: newId('td'),
          clientId,
          type: 'pdv_return',
          period,
          dueDate: vatDueDate(period),
          responsibleId: this.session.employeeId() ?? responsibleId,
          status,
        },
      ]);
      this.workflow.audit('tax.status', `pdv ${period} → ${status}`);
    }
  }
}

export function downloadText(filename: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
