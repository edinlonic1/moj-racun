import { describe, expect, it } from 'vitest';
import { centsToInput, pct, toCsv } from './client-logic';

describe('client-logic', () => {
  it('quotes csv cells with separators and quotes', () => {
    expect(toCsv([['a;b', 'say "hi"', 3]])).toBe('\uFEFF"a;b";"say ""hi""";3');
  });
  it('computes percentages safely', () => {
    expect(pct(25, 200)).toBe(12.5);
    expect(pct(5, 0)).toBeNull();
  });
  it('formats cents for inputs', () => {
    expect(centsToInput(123450)).toBe('1234,50');
  });
});
