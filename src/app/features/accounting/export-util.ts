/** Download rows as CSV (semicolon separated, UTF-8 BOM so Excel opens č/ć/š correctly). */
export function downloadCsv(filename: string, rows: (string | number)[][]): void {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(';')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Cents as plain decimal for CSV, e.g. 123456 -> "1234.56". */
export const csvAmount = (cents: number): string => (cents / 100).toFixed(2);

/**
 * Print / "save as PDF" one element: renders it in a hidden iframe with the app's styles (always light theme),
 * so the rest of the app shell does not need a print stylesheet.
 */
export function printElement(el: HTMLElement, title: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) return;
  const head = [...document.querySelectorAll('link[rel="stylesheet"], style')]
    .map((n) => n.outerHTML)
    .join('');
  doc.open();
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g, '&lt;')}</title>${head}` +
      `<style>body{background:#fff!important;color:#0f172a;padding:12px}.no-print{display:none!important}@page{margin:12mm}</style></head><body>${el.outerHTML}</body></html>`,
  );
  doc.close();
  setTimeout(() => {
    win.focus();
    win.print();
    setTimeout(() => iframe.remove(), 1500);
  }, 450);
}
