import { addDays, longDate, monthName, weekdayName } from '../../core/data/dates';
import { IsoDate } from '../../core/data/models';

/** Monday of the week containing `date`. */
export function startOfWeek(date: IsoDate): IsoDate {
  const dow = (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7; // Mon=0
  return addDays(date, -dow);
}

export function weekDays(anchor: IsoDate): IsoDate[] {
  const s = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
}

export interface MonthCell {
  date: IsoDate;
  inMonth: boolean;
}

/** 6 x 7 Monday-first grid covering the month of `anchor`. */
export function monthGrid(anchor: IsoDate): MonthCell[] {
  const month = anchor.slice(0, 7);
  const first = startOfWeek(month + '-01');
  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(first, i);
    return { date, inMonth: date.startsWith(month) };
  });
}

export function monthTitle(date: IsoDate, lang: string): string {
  return `${monthName(date, lang)} ${date.slice(0, 4)}`;
}

export function weekdayShort(date: IsoDate, lang: string): string {
  return weekdayName(date, lang, true);
}

export function dayLabel(date: IsoDate, lang: string): string {
  return longDate(date, lang);
}

/** Payroll payout date used in the calendar: the 10th of the period month. */
export function payrollDate(period: string): IsoDate {
  return `${period}-10`;
}
