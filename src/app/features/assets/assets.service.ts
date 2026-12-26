import { Injectable, inject } from '@angular/core';
import { today } from '../../core/data/dates';
import { DemoStore, newId } from '../../core/data/demo-store';
import { FixedAsset } from '../../core/data/models';
import { WorkflowService } from '../../core/workflows/workflow.service';
import { AccountingService } from '../accounting/accounting.service';
import { lastDayOf } from '../tax/tax.logic';
import { monthCharge } from './assets.logic';

export type PostResult = { ok: true; amount: number } | { ok: false; reason: 'future' | 'duplicate' | 'zero' };

// shortcut: intangibles have no 01xx account in the simplified chart, booked with equipment until the chart is extended.
const ASSET_ACCOUNT: Record<FixedAsset['category'], string> = {
  buildings: '0220',
  equipment: '0230',
  intangible: '0230',
  it: '0231',
  vehicles: '0232',
  furniture: '0233',
};

@Injectable({ providedIn: 'root' })
export class AssetsService {
  private readonly store = inject(DemoStore);
  private readonly workflow = inject(WorkflowService);
  private readonly accounting = inject(AccountingService);

  nextInventoryNo(): string {
    const max = this.store.state().fixedAssets.reduce((m, a) => Math.max(m, Number(a.inventoryNo.replace(/\D/g, '')) || 0), 0);
    return `OS-${String(max + 1).padStart(4, '0')}`;
  }

  add(a: Omit<FixedAsset, 'id' | 'status' | 'inventoryNo'>): FixedAsset {
    const asset: FixedAsset = { ...a, id: newId('fa'), inventoryNo: this.nextInventoryNo(), status: 'active' };
    this.store.update('fixedAssets', (l) => [...l, asset]);
    // Acquisition entry, so later depreciation (C 0290) is offset by the asset's cost on the balance sheet.
    this.accounting.postEntry({
      clientId: asset.clientId,
      date: asset.acquisitionDate,
      description: `Nabavka OS ${asset.inventoryNo} – ${asset.name}`,
      source: { type: 'manual' },
      lines: [
        { accountCode: ASSET_ACCOUNT[asset.category], debit: asset.cost, credit: 0, description: asset.name },
        { accountCode: '4320', debit: 0, credit: asset.cost, description: asset.name },
      ],
    });
    this.workflow.audit('asset.add', asset.inventoryNo);
    return asset;
  }

  dispose(id: string): void {
    this.store.update('fixedAssets', (l) => l.map((a) => (a.id === id ? { ...a, status: 'disposed' as const } : a)));
    this.workflow.audit('asset.dispose', id);
  }

  isPosted(clientId: string, ym: string): boolean {
    return this.store
      .state()
      .journalEntries.some((e) => e.clientId === clientId && e.source.type === 'depreciation' && e.source.id === ym && e.status !== 'reversed' && !e.reversalOfId);
  }

  /** Posts D 5400 / C 0290 for all active assets of the client; one posting per client and month. */
  postMonth(clientId: string, ym: string): PostResult {
    if (ym > today().slice(0, 7)) return { ok: false, reason: 'future' };
    if (this.isPosted(clientId, ym)) return { ok: false, reason: 'duplicate' };
    const amount = this.store
      .state()
      .fixedAssets.filter((a) => a.clientId === clientId && a.status === 'active')
      .reduce((s, a) => s + monthCharge(a, ym), 0);
    if (amount <= 0) return { ok: false, reason: 'zero' };
    this.accounting.postEntry({
      clientId,
      date: lastDayOf(ym),
      description: `Amortizacija ${ym}`,
      source: { type: 'depreciation', id: ym },
      lines: [
        { accountCode: '5400', debit: amount, credit: 0, description: 'Troškovi amortizacije' },
        { accountCode: '0290', debit: 0, credit: amount, description: 'Ispravka vrijednosti' },
      ],
    });
    this.workflow.audit('asset.depreciation', `${clientId} ${ym}`);
    return { ok: true, amount };
  }
}
