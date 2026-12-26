import { Injectable, computed, inject } from '@angular/core';
import { DemoStore } from '../../core/data/demo-store';
import { Office } from '../../core/data/models';
import { PlanCatalog } from './plans';

export interface FirmRow {
  office: Office;
  clients: number;
  employees: number;
  /** Monthly recurring revenue in cents; only paying (active / past_due) offices count. */
  mrr: number;
  storagePct: number;
  aiPct: number;
}

/**
 * Platform-admin read model. Intentionally reads DemoStore.state() across ALL offices:
 * the platform operator is cross-tenant by design (production: separate admin API with its own authorization).
 */
@Injectable({ providedIn: 'root' })
export class FirmStats {
  private readonly store = inject(DemoStore);
  private readonly plans = inject(PlanCatalog);

  readonly rows = computed<FirmRow[]>(() => {
    const s = this.store.state();
    return s.offices.map((office) => {
      const limits = this.plans.list().find((p) => p.id === office.plan)!.limits;
      const paying = office.subscriptionStatus === 'active' || office.subscriptionStatus === 'past_due';
      return {
        office,
        clients: s.clients.filter((c) => c.officeId === office.id && c.status !== 'archived').length,
        employees: s.employees.filter((e) => e.officeId === office.id).length,
        mrr: paying ? (this.plans.prices()[office.plan] ?? 0) : 0,
        storagePct: limits.storageMb ? office.storageUsedMb / limits.storageMb : 0,
        aiPct: office.aiCreditsLimit ? office.aiCreditsUsed / office.aiCreditsLimit : 0,
      };
    });
  });

  readonly totals = computed(() => {
    const r = this.rows();
    const count = (st: Office['subscriptionStatus']) => r.filter((x) => x.office.subscriptionStatus === st).length;
    return {
      firms: r.length,
      active: count('active'),
      trial: count('trial'),
      pastDue: count('past_due'),
      cancelled: count('cancelled'),
      mrr: r.reduce((a, x) => a + x.mrr, 0),
      clients: r.reduce((a, x) => a + x.clients, 0),
      employees: r.reduce((a, x) => a + x.employees, 0),
      storageMb: r.reduce((a, x) => a + x.office.storageUsedMb, 0),
      aiUsed: r.reduce((a, x) => a + x.office.aiCreditsUsed, 0),
      aiLimit: r.reduce((a, x) => a + x.office.aiCreditsLimit, 0),
    };
  });
}
