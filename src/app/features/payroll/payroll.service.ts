import { Injectable, inject } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { today } from '../../core/data/dates';
import { DemoStore, newId, nowIso } from '../../core/data/demo-store';
import { Absence, ClientEmployee, PayrollRun } from '../../core/data/models';
import { calculatePayroll } from '../../core/data/payroll';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { AccountingService } from '../accounting/accounting.service';
import { lastDayOf } from '../tax/tax.logic';
import { payrollJournalLines, runTotals } from './payroll.logic';

@Injectable({ providedIn: 'root' })
export class PayrollService {
  private readonly store = inject(DemoStore);
  private readonly session = inject(SessionService);
  private readonly workflow = inject(WorkflowService);
  private readonly accounting = inject(AccountingService);

  saveEmployee(e: Omit<ClientEmployee, 'id'> & { id?: string }): void {
    if (e.id) {
      this.store.update('clientEmployees', (l) => l.map((x) => (x.id === e.id ? { ...x, ...e, id: x.id } : x)));
    } else {
      this.store.update('clientEmployees', (l) => [...l, { ...e, id: newId('ce') }]);
    }
    this.workflow.audit(e.id ? 'employee.edit' : 'employee.add', e.name);
  }

  setActive(id: string, active: boolean): void {
    this.store.update('clientEmployees', (l) => l.map((x) => (x.id === id ? { ...x, active } : x)));
  }

  /** New draft run for a period; null when the client already has one for that period. */
  createRun(clientId: string, period: string): PayrollRun | null {
    if (this.store.state().payrollRuns.some((r) => r.clientId === clientId && r.period === period)) return null;
    const run: PayrollRun = { id: newId('pr'), clientId, period, status: 'draft', lines: [], createdAt: nowIso() };
    this.store.update('payrollRuns', (l) => [...l, run]);
    this.workflow.audit('payroll.create', period);
    return run;
  }

  /** (Re)calculates a draft/calculated run from the active employees. Returns line count. */
  calculate(id: string): number {
    const run = this.store.state().payrollRuns.find((r) => r.id === id);
    if (!run || (run.status !== 'draft' && run.status !== 'calculated')) return 0;
    const lines = this.store
      .state()
      .clientEmployees.filter((e) => e.clientId === run.clientId && e.active)
      .map((e) => calculatePayroll(e.id, e.grossSalary));
    this.setRun(id, { lines, status: lines.length ? 'calculated' : 'draft' });
    return lines.length;
  }

  approve(id: string): boolean {
    const run = this.store.state().payrollRuns.find((r) => r.id === id);
    if (!run || run.status !== 'calculated' || !this.session.allowed('payroll.approve')) return false;
    this.setRun(id, { status: 'approved' });
    this.workflow.audit('payroll.approve', run.period);
    return true;
  }

  /** Marks paid and posts the payroll journal entry (idempotent per run). */
  markPaid(id: string): boolean {
    const run = this.store.state().payrollRuns.find((r) => r.id === id);
    if (!run || run.status !== 'approved') return false;
    const already = this.store.state().journalEntries.some(
      (e) => e.source.type === 'payroll' && e.source.id === id && e.status !== 'reversed' && !e.reversalOfId,
    );
    if (!already) {
      const date = [lastDayOf(run.period), today()].sort()[0];
      this.accounting.postEntry({
        clientId: run.clientId,
        date,
        description: `Obračun plata ${run.period}`,
        source: { type: 'payroll', id },
        lines: payrollJournalLines(runTotals(run.lines), run.period),
      });
      this.workflow.logActivity('entry_posted', run.clientId, { count: '1' });
    }
    this.setRun(id, { status: 'paid' });
    this.workflow.audit('payroll.paid', run.period);
    return true;
  }

  requestAbsence(a: Omit<Absence, 'id' | 'status'>): void {
    this.store.update('absences', (l) => [...l, { ...a, id: newId('ab'), status: 'requested' }]);
  }

  decideAbsence(id: string, status: 'approved' | 'rejected'): void {
    this.store.update('absences', (l) => l.map((a) => (a.id === id ? { ...a, status } : a)));
    this.workflow.audit('absence.' + status, id);
  }

  private setRun(id: string, patch: Partial<PayrollRun>): void {
    this.store.update('payrollRuns', (l) => l.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
}
