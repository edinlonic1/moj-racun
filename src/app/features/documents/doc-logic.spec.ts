import { describe, expect, it } from 'vitest';
import { formatSize, totalsConsistent } from './doc-logic';

describe('doc-logic', () => {
  it('checks base + vat = total', () => {
    expect(totalsConsistent(10000, 1700, 11700)).toBe(true);
    expect(totalsConsistent(10000, 1700, 11600)).toBe(false);
    expect(totalsConsistent(0, 0, 0)).toBe(false);
  });
  it('formats sizes', () => {
    expect(formatSize(512)).toBe('512 KB');
    expect(formatSize(2048)).toBe('2.0 MB');
  });
});
