import { Injectable, inject } from '@angular/core';
import { today, addDays } from '../../core/data/dates';
import { DemoStore, newId } from '../../core/data/demo-store';
import { BankTransaction, CashEntry, IsoDate } from '../../core/data/models';
import { convert, toCents } from '../../core/data/money';
import { I18nService } from '../../core/i18n/i18n.service';
import { formatMoney } from '../../core/i18n/pipes';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { AccountingService } from '../accounting/accounting.service';
import { applyPayment, openAmount } from '../invoicing/invoicing.logic';
import { canApply, nextCashNumber, suggestMatches } from './banking.logic';

export interface TransactionInput {
  bankAccountId: string;
  clientId: string;
  date: IsoDate;
  description: string;
  counterparty: string;
  reference: string;
  /** Signed: + inflow, - outflow. */
  amount: number;
}

/** Banking commands. Production: bank-feed ingestion + API endpoints with the same names. */
@Injectable({ providedIn: 'root' })
export class BankingService {
  private readonly store = inject(DemoStore);
  private readonly accounting = inject(AccountingService);
  private readonly workflow = inject(WorkflowService);
  private readonly i18n = inject(I18nService);

  private tx(id: string) {
    return this.store.state().bankTransactions.find((t) => t.id === id);
  }
  private account(id: string) {
    return this.store.state().bankAccounts.find((a) => a.id === id);
  }
  private setTx(id: string, patch: Partial<BankTransaction>): void {
    this.store.update('bankTransactions', (list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  addTransaction(input: TransactionInput, statementId?: string): BankTransaction {
    const t: BankTransaction = { id: newId('bt'), status: 'unmatched', statementId, ...input };
    this.store.update('bankTransactions', (list) => [...list, t]);
    return t;
  }

  /** SIMULATED statement import: nothing is parsed; five plausible lines are generated for the account's client. */
  importStatement(bankAccountId: string, fileName: string): BankTransaction[] {
    const acc = this.account(bankAccountId);
    if (!acc) return [];
    const s = this.store.state();
    const open = s.invoices.filter((i) => i.clientId === acc.clientId && (i.status === 'issued' || i.status === 'partially_paid' || i.status === 'overdue'));
    const sales = open.find((i) => i.kind === 'sales');
    const purchase = open.find((i) => i.kind === 'purchase');
    const partner = (id: string) => s.partners.find((p) => p.id === id)?.name ?? '';
    let h = 0;
    for (const ch of fileName) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const amt = (min: number, span: number) => toCents(min + (h % span));
    const statementId = `IZ-${fileName.replace(/\.[^.]+$/, '').slice(0, 24)}`;
    const base = { bankAccountId, clientId: acc.clientId };
    const d = (n: number) => addDays(today(), -n);
    const lines: Omit<TransactionInput, 'bankAccountId' | 'clientId'>[] = [
      sales
        ? { date: d(0), description: `Uplata po fakturi ${sales.number}`, counterparty: partner(sales.partnerId), reference: sales.number, amount: convert(openAmount(sales), sales.currency, acc.currency) }
        : { date: d(0), description: 'Uplata kupca', counterparty: 'Kupac d.o.o.', reference: 'KUP-' + (h % 900 + 100), amount: amt(300, 900) },
      purchase
        ? { date: d(1), description: `Plaćanje fakture ${purchase.number}`, counterparty: partner(purchase.partnerId), reference: purchase.number, amount: -convert(openAmount(purchase), purchase.currency, acc.currency) }
        : { date: d(1), description: 'Plaćanje dobavljaču', counterparty: 'Dobavljač d.o.o.', reference: 'DOB-' + (h % 900 + 100), amount: -amt(120, 500) },
      { date: d(2), description: 'Naknada za SMS obavještenja', counterparty: acc.bank, reference: 'NAKNADA', amount: -toCents(3 + (h % 6)) },
      { date: d(3), description: 'Uplata kupca – avans', counterparty: 'Avans kupac', reference: 'AVANS', amount: amt(200, 700) },
      { date: d(4), description: 'Komunalne usluge', counterparty: 'Komunalno d.o.o.', reference: 'KOM-' + (h % 90 + 10), amount: -amt(40, 160) },
    ];
    const created = lines.map((l) => this.addTransaction({ ...base, ...l }, statementId));
    this.workflow.audit('bank.import.simulated', fileName);
    return created;
  }

  /** Match a transaction to an open invoice: posts the payment entry, updates invoice and transaction. */
  match(txId: string, invoiceId: string): boolean {
    const tx = this.tx(txId);
    const inv = this.store.state().invoices.find((i) => i.id === invoiceId);
    const acc = tx && this.account(tx.bankAccountId);
    if (!tx || !inv || !acc || tx.status === 'matched' || !canApply(tx, acc, inv)) return false;
    const abs = Math.abs(tx.amount);
    const bam = convert(abs, acc.currency, 'BAM');
    const inInvoiceCurrency = convert(abs, acc.currency, inv.currency);
    const partner = this.store.state().partners.find((p) => p.id === inv.partnerId)?.name ?? tx.counterparty;
    const inflow = tx.amount > 0;
    const je = this.accounting.postEntry({
      clientId: tx.clientId,
      date: tx.date,
      description: `${inflow ? 'Naplata' : 'Plaćanje'} ${inv.number} – ${partner}`,
      source: { type: 'bank', id: tx.id },
      lines: inflow
        ? [
            { accountCode: '2410', debit: bam, credit: 0, description: partner },
            { accountCode: '2010', debit: 0, credit: bam, description: inv.number },
          ]
        : [
            { accountCode: '4320', debit: bam, credit: 0, description: inv.number },
            { accountCode: '2410', debit: 0, credit: bam, description: partner },
          ],
    });
    const upd = applyPayment(inv, inInvoiceCurrency);
    this.store.patch((st) => ({
      invoices: st.invoices.map((i) => (i.id === inv.id ? { ...i, ...upd } : i)),
      bankTransactions: st.bankTransactions.map((t) =>
        t.id === txId ? { ...t, status: 'matched' as const, matchedInvoiceId: inv.id, journalEntryId: je.id } : t,
      ),
    }));
    if (inflow) {
      this.workflow.logActivity('payment_received', tx.clientId, { amount: formatMoney(abs, this.i18n.lang(), acc.currency) });
    }
    return true;
  }

  /** Auto-match every transaction whose best suggestion is high confidence. Returns the number matched. */
  autoMatch(clientId: string): number {
    const s = this.store.state();
    let n = 0;
    for (const t of s.bankTransactions.filter((x) => x.clientId === clientId && x.status === 'unmatched')) {
      const acc = this.account(t.bankAccountId);
      if (!acc) continue;
      const best = suggestMatches(t, acc, this.store.state().invoices)[0];
      if (best?.confidence === 'high' && this.match(t.id, best.invoice.id)) n++;
    }
    return n;
  }

  /** Book an outflow as bank charges: D 5500 / C 2410. */
  bookFee(txId: string): boolean {
    const tx = this.tx(txId);
    const acc = tx && this.account(tx.bankAccountId);
    if (!tx || !acc || tx.status === 'matched' || tx.amount >= 0) return false;
    const bam = convert(-tx.amount, acc.currency, 'BAM');
    const je = this.accounting.postEntry({
      clientId: tx.clientId,
      date: tx.date,
      description: `Troškovi platnog prometa – ${tx.description}`,
      source: { type: 'bank', id: tx.id },
      lines: [
        { accountCode: '5500', debit: bam, credit: 0, description: tx.description },
        { accountCode: '2410', debit: 0, credit: bam, description: tx.counterparty },
      ],
    });
    this.setTx(txId, { status: 'matched', journalEntryId: je.id });
    return true;
  }

  ignore(txId: string): void {
    this.setTx(txId, { status: 'ignored' });
  }
  restore(txId: string): void {
    const t = this.tx(txId);
    if (t?.status === 'ignored') this.setTx(txId, { status: 'unmatched' });
  }

  // ---------- Cash register (blagajna) ----------

  addCashEntry(input: { clientId: string; date: IsoDate; description: string; amount: number; counterAccount: string }): CashEntry {
    const existing = this.store.state().cashEntries.filter((c) => c.clientId === input.clientId);
    const entry: CashEntry = {
      id: newId('ca'),
      clientId: input.clientId,
      date: input.date,
      number: nextCashNumber(existing),
      description: input.description,
      amount: input.amount,
    };
    const abs = Math.abs(input.amount);
    this.accounting.postEntry({
      clientId: input.clientId,
      date: input.date,
      description: `Blagajna ${entry.number} – ${input.description}`,
      source: { type: 'manual' },
      lines:
        input.amount > 0
          ? [
              { accountCode: '2430', debit: abs, credit: 0, description: input.description },
              { accountCode: input.counterAccount, debit: 0, credit: abs, description: input.description },
            ]
          : [
              { accountCode: input.counterAccount, debit: abs, credit: 0, description: input.description },
              { accountCode: '2430', debit: 0, credit: abs, description: input.description },
            ],
    });
    this.store.update('cashEntries', (list) => [...list, entry]);
    return entry;
  }
}
