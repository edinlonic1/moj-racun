import { TestBed } from '@angular/core/testing';
import { DemoStore } from '../data/demo-store';
import { WorkflowService } from './workflow.service';

describe('WorkflowService.approveDocument', () => {
  beforeEach(() => localStorage.clear());

  it('approves a reviewed document once; a second approval creates nothing', () => {
    const store = TestBed.inject(DemoStore);
    const wf = TestBed.inject(WorkflowService);
    const doc = store.state().documents.find((d) => d.status === 'review' && d.ocr)!;
    expect(doc).toBeTruthy();
    const before = store.state().journalEntries.length;

    const res = wf.approveDocument(doc.id, doc.ocr!);
    expect(res).not.toBeNull();
    // Entry is built from the invoice lines, so it balances and matches the invoice gross.
    const debit = res!.entry.lines.reduce((s, l) => s + l.debit, 0);
    const credit = res!.entry.lines.reduce((s, l) => s + l.credit, 0);
    expect(debit).toBe(credit);

    expect(wf.approveDocument(doc.id, doc.ocr!)).toBeNull();
    expect(store.state().journalEntries.length).toBe(before + 1);
  });
});
