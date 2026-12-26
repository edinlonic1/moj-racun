import { Cents } from '../../core/data/models';

/** CSV with ';' separator and BOM (opens correctly in Bosnian-locale Excel). */
export function toCsv(rows: readonly (string | number)[][]): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

export function downloadBlob(content: BlobPart, filename: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Percentage with one decimal, or null when the denominator is zero. */
export function pct(part: Cents, whole: Cents): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 1000) / 10;
}

export const JIB_RE = /^\d{13}$/;
export const PDV_RE = /^\d{12}$/;

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Cents -> plain editable amount "1234,50". */
export function centsToInput(c: Cents): string {
  return (c / 100).toFixed(2).replace('.', ',');
}
