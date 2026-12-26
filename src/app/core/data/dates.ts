import { IsoDate } from './models';

export const TIME_ZONE = 'Europe/Sarajevo';

/** Today's calendar date in Sarajevo as YYYY-MM-DD. */
export function today(): IsoDate {
  return toIsoDate(new Date());
}

export function toIsoDate(d: Date): IsoDate {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(d);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMonths(date: IsoDate, months: number): IsoDate {
  const d = new Date(date + 'T12:00:00Z');
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / 86_400_000);
}

/** 'YYYY-MM' of a date. */
export function monthOf(date: IsoDate): string {
  return date.slice(0, 7);
}

/** Last N months as 'YYYY-MM', oldest first, ending with the month of `end`. */
export function lastMonths(n: number, end: IsoDate = today()): string[] {
  const first = addMonths(end.slice(0, 7) + '-01', -(n - 1));
  return Array.from({ length: n }, (_, i) => monthOf(addMonths(first, i)));
}

/** DD.MM.YYYY regardless of language (required for bs-BA; also used for en-US for consistency in the demo). */
export function formatDate(date: IsoDate | null | undefined): string {
  if (!date) return '—';
  const [y, m, d] = date.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? '';
  return `${p('day')}.${p('month')}.${p('year')} ${p('hour')}:${p('minute')}`;
}

const MONTHS = {
  'bs-BA': ['januar', 'februar', 'mart', 'april', 'maj', 'juni', 'juli', 'august', 'septembar', 'oktobar', 'novembar', 'decembar'],
  'en-US': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const WEEKDAYS = {
  'bs-BA': ['nedjelja', 'ponedjeljak', 'utorak', 'srijeda', 'četvrtak', 'petak', 'subota'],
  'en-US': ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};
type L = keyof typeof MONTHS;
const lang = (l: string): L => (l === 'en-US' ? 'en-US' : 'bs-BA');

/** Month name for 'YYYY-MM' (or a date). Built-in tables: not every browser ships Bosnian locale data. */
export function monthName(ym: string, l: string, short = false): string {
  const name = MONTHS[lang(l)][Number(ym.slice(5, 7)) - 1] ?? '';
  return short ? name.slice(0, 3) : name;
}

export function weekdayName(date: IsoDate, l: string, short = false): string {
  const name = WEEKDAYS[lang(l)][new Date(date + 'T12:00:00Z').getUTCDay()];
  return short ? name.slice(0, 3) : name;
}

/** "subota, 26. decembar 2026" / "Saturday, December 26, 2026" */
export function longDate(date: IsoDate, l: string): string {
  const [y, , d] = date.split('-');
  const wd = weekdayName(date, l);
  const m = monthName(date, l);
  return lang(l) === 'bs-BA' ? `${wd}, ${Number(d)}. ${m} ${y}.` : `${wd}, ${m} ${Number(d)}, ${y}`;
}
