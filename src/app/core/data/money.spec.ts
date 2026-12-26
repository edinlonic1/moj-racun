import { describe, expect, it } from 'vitest';
import { convert, invoiceTotals, parseMoney, percentOf, splitGross } from './money';

describe('money', () => {
  it('computes VAT without float drift', () => {
    expect(percentOf(1999, 17)).toBe(340); // 3.3983 -> 3.40
    const t = invoiceTotals([
      { description: 'a', quantity: 3, unitPrice: 33333, vatRate: 17, discountPct: 10 },
      { description: 'b', quantity: 1, unitPrice: 10, vatRate: 0, discountPct: 0 },
    ]);
    expect(t.net).toBe(89999 + 10);
    expect(t.vat).toBe(15300);
    expect(t.gross).toBe(t.net + t.vat);
    expect(t.vatByRate[17]).toBe(15300);
  });

  it('parses Bosnian and English formats', () => {
    expect(parseMoney('1.234,56')).toBe(123456);
    expect(parseMoney('1,234.56 KM')).toBe(123456);
    expect(parseMoney('12,5')).toBe(1250);
    expect(parseMoney('-7')).toBe(-700);
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('1.2.3')).toBeNull();
  });

  it('splits gross and converts at the peg', () => {
    const s = splitGross(11700, 17);
    expect(s).toEqual({ net: 10000, vat: 1700 });
    expect(convert(10000, 'EUR', 'BAM')).toBe(19558);
  });
});
