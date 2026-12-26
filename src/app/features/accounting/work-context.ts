import { Injectable, computed, inject, signal } from '@angular/core';
import { addMonths, today } from '../../core/data/dates';
import { ScopedData } from '../../core/data/scoped-data';

export type PeriodPreset = 'thisMonth' | 'lastMonth' | 'last3' | 'thisYear' | 'lastYear' | 'custom';
export const PERIOD_PRESETS: PeriodPreset[] = [
  'thisMonth',
  'lastMonth',
  'last3',
  'thisYear',
  'lastYear',
  'custom',
];

const lastDay = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
};

/** Client + period selection shared by Accounting, Invoicing and Banking screens. */
@Injectable({ providedIn: 'root' })
export class WorkContext {
  private readonly data = inject(ScopedData);
  /** '' = not chosen yet (lists show all, single-client screens use the first active client). */
  readonly selected = signal('');
  readonly preset = signal<PeriodPreset>('last3');
  readonly customFrom = signal(`${today().slice(0, 4)}-01-01`);
  readonly customTo = signal(today());

  readonly single = computed(() => {
    const s = this.selected();
    return s && s !== 'all' && this.data.client(s) ? s : (this.data.activeClients()[0]?.id ?? '');
  });
  /** 'all' or a client id for list screens. */
  readonly listClient = computed(() => {
    const s = this.selected();
    return !s || s === 'all' ? 'all' : this.data.client(s) ? s : 'all';
  });

  readonly period = computed<{ from: string; to: string }>(() => {
    const t = today();
    const ym = t.slice(0, 7);
    switch (this.preset()) {
      case 'thisMonth':
        return { from: `${ym}-01`, to: lastDay(ym) };
      case 'lastMonth': {
        const p = addMonths(`${ym}-01`, -1).slice(0, 7);
        return { from: `${p}-01`, to: lastDay(p) };
      }
      case 'last3':
        return { from: `${addMonths(`${ym}-01`, -2)}`, to: t };
      case 'thisYear':
        return { from: `${t.slice(0, 4)}-01-01`, to: `${t.slice(0, 4)}-12-31` };
      case 'lastYear': {
        const y = Number(t.slice(0, 4)) - 1;
        return { from: `${y}-01-01`, to: `${y}-12-31` };
      }
      default:
        return { from: this.customFrom(), to: this.customTo() || t };
    }
  });
}
