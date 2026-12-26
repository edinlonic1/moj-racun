import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input } from '@angular/core';
import { Invoice } from '../../core/data/models';
import { convert, invoiceTotals, lineTotals } from '../../core/data/money';
import { ScopedData } from '../../core/data/scoped-data';
import { I18N_PIPES } from '../../core/i18n/pipes';
import { printElement } from '../accounting/export-util';

/** PDF-like invoice document (always white "paper"). Print / save as PDF through the browser. */
@Component({
  selector: 'app-invoice-preview',
  imports: [...I18N_PIPES],
  template: `
    <div class="relative bg-white text-slate-900 border border-slate-200 rounded-lg shadow-sm p-8 overflow-hidden text-[13px] leading-snug" data-paper>
      <div class="pointer-events-none absolute inset-0 flex items-center justify-center select-none" aria-hidden="true">
        <span class="text-[110px] font-black tracking-widest text-slate-900/[0.06] -rotate-24">DEMO</span>
      </div>
      <div class="relative">
        <div class="flex justify-between gap-6">
          <div>
            <div class="text-lg font-bold">{{ client()?.name }}</div>
            <div class="text-slate-600">{{ client()?.address }}, {{ client()?.city }}</div>
            <div class="text-slate-600">JIB: {{ client()?.jib }}</div>
            @if (client()?.vatNumber) {
              <div class="text-slate-600">{{ 'invoicing.pdvNo' | t }}: {{ client()?.vatNumber }}</div>
            }
            <div class="text-slate-600">{{ client()?.email }} · {{ client()?.phone }}</div>
          </div>
          <div class="text-right">
            <div class="text-xl font-bold tracking-wide uppercase">
              {{ (invoice().kind === 'sales' ? 'invoicing.doc.sales' : 'invoicing.doc.purchase') | t }}
            </div>
            <div class="text-base font-semibold tabular">{{ invoice().number }}</div>
            <div class="mt-2 text-slate-600">{{ 'invoicing.issueDate' | t }}: <span class="tabular">{{ invoice().issueDate | date }}</span></div>
            <div class="text-slate-600">{{ 'invoicing.dueDate' | t }}: <span class="tabular">{{ invoice().dueDate | date }}</span></div>
            <div class="text-slate-600">{{ 'common.currency' | t }}: {{ invoice().currency }}</div>
          </div>
        </div>

        <div class="mt-6 rounded-md border border-slate-200 bg-slate-50 p-3 max-w-sm">
          <div class="text-[11px] uppercase tracking-wide text-slate-500">{{ (invoice().kind === 'sales' ? 'invoicing.buyer' : 'invoicing.supplier') | t }}</div>
          <div class="font-semibold">{{ partner()?.name }}</div>
          <div class="text-slate-600">{{ partner()?.city }}</div>
          <div class="text-slate-600">JIB: {{ partner()?.jib }}</div>
        </div>

        <table class="mt-6 w-full border-collapse">
          <thead>
            <tr class="border-b-2 border-slate-800 text-[11px] uppercase tracking-wide text-slate-600">
              <th class="text-left py-1.5 w-8">#</th>
              <th class="text-left py-1.5">{{ 'invoicing.line.description' | t }}</th>
              <th class="text-right py-1.5">{{ 'invoicing.line.qty' | t }}</th>
              <th class="text-right py-1.5">{{ 'invoicing.line.price' | t }}</th>
              <th class="text-right py-1.5">{{ 'invoicing.line.discount' | t }}</th>
              <th class="text-right py-1.5">{{ 'invoicing.line.vat' | t }}</th>
              <th class="text-right py-1.5">{{ 'invoicing.line.net' | t }}</th>
            </tr>
          </thead>
          <tbody>
            @for (l of invoice().lines; track $index; let i = $index) {
              <tr class="border-b border-slate-200">
                <td class="py-1.5 text-slate-500">{{ i + 1 }}</td>
                <td class="py-1.5">{{ l.description }}</td>
                <td class="py-1.5 text-right tabular">{{ l.quantity | num: 2 }}</td>
                <td class="py-1.5 text-right tabular">{{ l.unitPrice | money: invoice().currency }}</td>
                <td class="py-1.5 text-right tabular">{{ l.discountPct }}%</td>
                <td class="py-1.5 text-right tabular">{{ l.vatRate }}%</td>
                <td class="py-1.5 text-right tabular">{{ net(i) | money: invoice().currency }}</td>
              </tr>
            }
          </tbody>
        </table>

        <div class="mt-4 flex flex-wrap justify-between gap-6">
          <div class="min-w-56">
            <div class="text-[11px] uppercase tracking-wide text-slate-500 mb-1">{{ 'invoicing.vatBreakdown' | t }}</div>
            <table class="text-[12px]">
              <thead><tr class="text-slate-500"><th class="text-left pr-4 font-medium">{{ 'invoicing.line.vat' | t }}</th><th class="text-right pr-4 font-medium">{{ 'invoicing.line.net' | t }}</th><th class="text-right font-medium">{{ 'invoicing.vatAmount' | t }}</th></tr></thead>
              <tbody>
                @for (r of vatRows(); track r.rate) {
                  <tr><td class="pr-4 tabular">{{ r.rate }}%</td><td class="pr-4 text-right tabular">{{ r.base | money: invoice().currency }}</td><td class="text-right tabular">{{ r.vat | money: invoice().currency }}</td></tr>
                }
              </tbody>
            </table>
          </div>
          <div class="min-w-64">
            <div class="flex justify-between py-0.5"><span class="text-slate-600">{{ 'invoicing.totalNet' | t }}</span><span class="tabular">{{ totals().net | money: invoice().currency }}</span></div>
            <div class="flex justify-between py-0.5"><span class="text-slate-600">{{ 'invoicing.totalVat' | t }}</span><span class="tabular">{{ totals().vat | money: invoice().currency }}</span></div>
            <div class="flex justify-between py-1.5 mt-1 border-t-2 border-slate-800 text-base font-bold"><span>{{ 'invoicing.totalGross' | t }}</span><span class="tabular">{{ totals().gross | money: invoice().currency }}</span></div>
            @if (invoice().currency === 'EUR') {
              <div class="flex justify-between text-slate-500 text-[12px]"><span>{{ 'invoicing.bamEquivalent' | t }}</span><span class="tabular">{{ bamGross() | money }}</span></div>
            }
            @if (invoice().paidAmount > 0) {
              <div class="flex justify-between py-0.5 text-slate-600"><span>{{ 'invoicing.paid' | t }}</span><span class="tabular">{{ invoice().paidAmount | money: invoice().currency }}</span></div>
              <div class="flex justify-between py-0.5 font-semibold"><span>{{ 'invoicing.openAmount' | t }}</span><span class="tabular">{{ totals().gross - invoice().paidAmount | money: invoice().currency }}</span></div>
            }
          </div>
        </div>

        <div class="mt-6 grid grid-cols-2 gap-4 text-[12px] text-slate-600 border-t border-slate-200 pt-3">
          <div>
            <div class="text-[11px] uppercase tracking-wide text-slate-500">{{ 'invoicing.paymentDetails' | t }}</div>
            @if (bank(); as b) {
              <div>{{ b.bank }}</div>
              <div class="tabular">IBAN: {{ b.iban }}</div>
            }
            <div>{{ 'invoicing.reference' | t }}: <span class="tabular">{{ invoice().number }}</span></div>
          </div>
          <div>
            @if (invoice().note) {
              <div class="text-[11px] uppercase tracking-wide text-slate-500">{{ 'common.notes' | t }}</div>
              <div>{{ invoice().note }}</div>
            }
          </div>
        </div>
        <div class="mt-4 text-[10px] text-slate-400">{{ 'invoicing.demoFooter' | t }}</div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoicePreviewComponent {
  private readonly data = inject(ScopedData);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly invoice = input.required<Invoice>();

  protected readonly client = computed(() => this.data.client(this.invoice().clientId));
  protected readonly partner = computed(() => this.data.partners().find((p) => p.id === this.invoice().partnerId));
  protected readonly bank = computed(() => {
    const accs = this.data.bankAccounts().filter((b) => b.clientId === this.invoice().clientId);
    return accs.find((b) => b.currency === this.invoice().currency) ?? accs[0];
  });
  protected readonly totals = computed(() => invoiceTotals(this.invoice().lines));
  protected readonly bamGross = computed(() => convert(this.totals().gross, 'EUR', 'BAM'));
  protected readonly vatRows = computed(() => {
    const m = new Map<number, { base: number; vat: number }>();
    for (const l of this.invoice().lines) {
      const t = lineTotals(l);
      const r = m.get(l.vatRate) ?? { base: 0, vat: 0 };
      r.base += t.net;
      r.vat += t.vat;
      m.set(l.vatRate, r);
    }
    return [...m.entries()].sort(([a], [b]) => b - a).map(([rate, v]) => ({ rate, ...v }));
  });

  protected net(i: number): number {
    return lineTotals(this.invoice().lines[i]).net;
  }
  print(): void {
    printElement(this.el.nativeElement, this.invoice().number);
  }
}
