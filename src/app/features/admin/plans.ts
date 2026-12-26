import { Injectable, computed, signal } from '@angular/core';
import { PLAN_ORDER } from '../../core/auth/permissions';
import { Cents, PlanId } from '../../core/data/models';

/** Limits per plan; `null` = unlimited / custom (Enterprise). Demo pricing assumptions, no payment is ever processed. */
export interface PlanLimits {
  clients: number | null;
  employees: number | null;
  storageMb: number | null;
  aiCredits: number | null;
}
export interface PlanDef {
  id: PlanId;
  limits: PlanLimits;
  /** i18n keys under settings.plan.feature.* */
  features: string[];
}

// Tier order and module gating live in core (enforced by SessionService); the feature lists below are the marketing copy of that matrix.
export { PLAN_ORDER };
export const YEARLY_DISCOUNT_PCT = 15;

export const PLANS: Record<PlanId, PlanDef> = {
  starter: {
    id: 'starter',
    limits: { clients: 15, employees: 3, storageMb: 2048, aiCredits: 300 },
    features: ['bookkeeping', 'documents', 'ocr', 'tasks', 'portalBasic', 'supportEmail'],
  },
  professional: {
    id: 'professional',
    limits: { clients: 50, employees: 8, storageMb: 10240, aiCredits: 2000 },
    features: ['everythingStarter', 'payroll', 'assets', 'grants', 'portal', 'supportEmail'],
  },
  business: {
    id: 'business',
    limits: { clients: 150, employees: 25, storageMb: 51200, aiCredits: 5000 },
    features: ['everythingPro', 'reports', 'assistant', 'integrations', 'automation', 'multiOffice', 'supportPriority'],
  },
  enterprise: {
    id: 'enterprise',
    limits: { clients: null, employees: null, storageMb: null, aiCredits: null },
    features: ['everythingBusiness', 'sso', 'sla', 'customIntegrations', 'dedicatedManager'],
  },
};

export const DEFAULT_PRICES: Record<PlanId, Cents | null> = {
  starter: 9900,
  professional: 19900,
  business: 34900,
  enterprise: null,
};

/** Yearly billing = 12 months minus the yearly discount. */
export function yearlyPrice(monthly: Cents): Cents {
  return Math.round((monthly * 12 * (100 - YEARLY_DISCOUNT_PCT)) / 100);
}

/** Usage ratio 0..1+ (null limit = unlimited -> 0). */
export function usageRatio(used: number, limit: number | null): number {
  return limit ? used / limit : 0;
}

const KEY = 'mojracun.planPrices';

/** Editable demo price list (admin Plans tab), shared with the office subscription screen. */
@Injectable({ providedIn: 'root' })
export class PlanCatalog {
  private readonly _prices = signal<Record<PlanId, Cents | null>>(this.load());
  readonly prices = this._prices.asReadonly();
  readonly list = computed(() => PLAN_ORDER.map((id) => PLANS[id]));

  price(id: PlanId): Cents | null {
    return this._prices()[id];
  }

  setPrice(id: PlanId, cents: Cents | null): void {
    this._prices.update((p) => ({ ...p, [id]: cents }));
    localStorage.setItem(KEY, JSON.stringify(this._prices()));
  }

  resetPrices(): void {
    this._prices.set({ ...DEFAULT_PRICES });
    localStorage.removeItem(KEY);
  }

  private load(): Record<PlanId, Cents | null> {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return { ...DEFAULT_PRICES, ...(JSON.parse(raw) as Record<PlanId, Cents | null>) };
    } catch {
      // fall through to defaults
    }
    return { ...DEFAULT_PRICES };
  }
}

export function formatMb(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}
