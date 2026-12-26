import { describe, expect, it } from 'vitest';
import { createSeed } from '../../core/data/seed/seed';
import { SCENARIOS, takeSnapshot } from './scenarios';

describe('presentation scenarios', () => {
  it('derives step completion from data changes', () => {
    const s = createSeed();
    const snap = takeSnapshot(s, new Date().toISOString());
    const step = SCENARIOS[0].steps[1];
    expect(step.done?.(s, snap)).toBe(false);
    const added = { ...s, clients: [...s.clients, { ...s.clients[0], id: 'new-client' }] };
    expect(step.done?.(added, snap)).toBe(true);
  });
});
