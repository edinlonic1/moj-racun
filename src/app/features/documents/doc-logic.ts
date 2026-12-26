import { Cents, DocumentCategory, DocumentFile, OcrResult } from '../../core/data/models';

export const DOC_CATEGORIES: DocumentCategory[] = [
  'purchase_invoice', 'sales_invoice', 'bank_statement', 'contract', 'payroll',
  'tax', 'registration', 'grant_application', 'other',
];
export const DOC_STATUSES: DocumentFile['status'][] = ['uploaded', 'processing', 'review', 'approved', 'archived'];
export const DOC_SOURCES: DocumentFile['source'][] = ['office', 'portal', 'email', 'integration'];
export const LOW_CONFIDENCE = 0.8;

/** Net + VAT must equal gross, to the cent. */
export function totalsConsistent(base: Cents, vat: Cents, total: Cents): boolean {
  return total > 0 && base + vat === total;
}

export function fieldConfidence(ocr: OcrResult, key: string): number {
  return ocr.fieldConfidence[key] ?? ocr.confidence;
}

export function formatSize(kb: number): string {
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

/** Plain-text stand-in for documents that were seeded without a real file (demo download). */
export function documentText(doc: DocumentFile): string {
  const lines = [`MojRačun – demo`, `${doc.name}`, `Category: ${doc.category}`, `Uploaded: ${doc.uploadedAt}`];
  if (doc.ocr) {
    const o = doc.ocr;
    lines.push(
      '',
      `Supplier: ${o.supplier} (JIB ${o.supplierJib})`,
      `Invoice: ${o.invoiceNumber}`,
      `Issued: ${o.issueDate}  Due: ${o.dueDate}`,
      `Base: ${(o.taxBase / 100).toFixed(2)}  VAT: ${(o.vat / 100).toFixed(2)}  Total: ${(o.total / 100).toFixed(2)} ${o.currency}`,
    );
  }
  lines.push('', 'Fictional demo content.');
  return lines.join('\n');
}
