import { Cents, InvoiceLine } from './models';

// Decimal-safe money: every amount is an integer number of minor units (1 KM = 100 feninga).
// Floats only appear transiently inside a single multiplication and are rounded immediately.

/** Round half away from zero to an integer number of cents. */
export function roundCents(value: number): Cents {
  return Math.sign(value) * Math.round(Math.abs(value) + Number.EPSILON * Math.abs(value));
}

export function toCents(amount: number): Cents {
  return roundCents(amount * 100);
}

export function fromCents(cents: Cents): number {
  return cents / 100;
}

/** Parse user input such as "1.234,56", "1234.56" or "1234,5" into cents. Returns null if invalid. */
export function parseMoney(input: string): Cents | null {
  const s = input.trim().replace(/\s|KM|BAM|EUR|€/gi, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  const decimalSep = lastComma > lastDot ? ',' : '.';
  const normalized =
    decimalSep === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, frac = ''] = normalized.replace('-', '').split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return normalized.startsWith('-') ? -cents : cents;
}

export function percentOf(amount: Cents, pct: number): Cents {
  return roundCents((amount * pct) / 100);
}

export function sum(values: readonly Cents[]): Cents {
  return values.reduce((a, b) => a + b, 0);
}

export interface LineTotals {
  net: Cents;
  discount: Cents;
  vat: Cents;
  gross: Cents;
}

export function lineTotals(line: InvoiceLine): LineTotals {
  const base = roundCents(line.quantity * line.unitPrice);
  const discount = percentOf(base, line.discountPct);
  const net = base - discount;
  const vat = percentOf(net, line.vatRate);
  return { net, discount, vat, gross: net + vat };
}

export function invoiceTotals(
  lines: readonly InvoiceLine[],
): LineTotals & { vatByRate: Record<number, Cents> } {
  const vatByRate: Record<number, Cents> = {};
  const totals = { net: 0, discount: 0, vat: 0, gross: 0 };
  for (const l of lines) {
    const t = lineTotals(l);
    totals.net += t.net;
    totals.discount += t.discount;
    totals.vat += t.vat;
    totals.gross += t.gross;
    vatByRate[l.vatRate] = (vatByRate[l.vatRate] ?? 0) + t.vat;
  }
  return { ...totals, vatByRate };
}

/** Split a gross amount into net + VAT for a given rate (used by OCR and cash entries). */
export function splitGross(gross: Cents, vatRate: number): { net: Cents; vat: Cents } {
  const net = roundCents((gross * 100) / (100 + vatRate));
  return { net, vat: gross - net };
}

/** Fixed EUR peg of the convertible mark. */
export const BAM_PER_EUR = 1.95583;

export function convert(amount: Cents, from: 'BAM' | 'EUR', to: 'BAM' | 'EUR'): Cents {
  if (from === to) return amount;
  return from === 'EUR' ? roundCents(amount * BAM_PER_EUR) : roundCents(amount / BAM_PER_EUR);
}
