import { TestBed } from '@angular/core/testing';
import { SessionService } from './session.service';

describe('SessionService edition gate', () => {
  beforeEach(() => localStorage.clear());

  it('hides roadmap modules until the demo shows the roadmap; plan gating still applies', () => {
    const session = TestBed.inject(SessionService); // office owner of o1 (business plan)
    expect(session.can('documents')).toBe(true);
    expect(session.can('reports')).toBe(true);
    expect(session.can('payroll')).toBe(false);
    expect(session.can('integrations')).toBe(false);

    session.setRoadmap(true);
    expect(session.can('payroll')).toBe(true);
    expect(session.can('integrations')).toBe(true);
  });
});
