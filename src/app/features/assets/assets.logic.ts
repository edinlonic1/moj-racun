import { addMonths } from '../../core/data/dates';
import { Cents, FixedAsset } from '../../core/data/models';

// Straight-line depreciation, monthly. Convention (demo): the acquisition month itself is not depreciated;
// the first monthly charge falls in the following month. Accumulated depreciation is capped at cost.

type A = Pick<FixedAsset, 'cost' | 'depreciationRatePct' | 'acquisitionDate'>;

/** Whole months between the acquisition month and `ym` (0 when not yet depreciating). */
export function monthsDepreciated(acquisitionDate: string, ym: string): number {
  const [ay, am] = acquisitionDate.split('-').map(Number);
  const [y, m] = ym.split('-').map(Number);
  return Math.max(0, (y - ay) * 12 + (m - am));
}

/** Accumulated depreciation at the end of month `ym`. Computed from the total so cents never drift. */
export function accumulatedAt(a: A, ym: string): Cents {
  const raw = Math.round((a.cost * a.depreciationRatePct * monthsDepreciated(a.acquisitionDate, ym)) / 1200);
  return Math.min(a.cost, raw);
}

export function bookValueAt(a: A, ym: string): Cents {
  return a.cost - accumulatedAt(a, ym);
}

/** Depreciation charge for one month. */
export function monthCharge(a: A, ym: string): Cents {
  return accumulatedAt(a, ym) - accumulatedAt(a, addMonths(ym + '-01', -1).slice(0, 7));
}

export interface ScheduleRow {
  year: number;
  opening: Cents;
  charge: Cents;
  closing: Cents;
  bookValue: Cents;
}

/** Yearly schedule from the acquisition year until fully depreciated (max 60 rows). */
export function yearlySchedule(a: A): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  const first = Number(a.acquisitionDate.slice(0, 4));
  let prev = 0;
  for (let y = first; y < first + 60; y++) {
    const closing = accumulatedAt(a, `${y}-12`);
    rows.push({ year: y, opening: prev, charge: closing - prev, closing, bookValue: a.cost - closing });
    prev = closing;
    if (closing >= a.cost || a.depreciationRatePct <= 0) break;
  }
  return rows;
}
