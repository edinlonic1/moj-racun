import { Pipe, PipeTransform, inject } from '@angular/core';
import { formatDate, formatDateTime } from '../data/dates';
import { Cents, Currency, LocalizedText } from '../data/models';
import { I18nService } from './i18n.service';

// Impure so they re-run when the language signal changes; the signal read inside makes the
// template's reactive context track the language, which is what triggers re-render under OnPush/zoneless.

@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(key: string, params?: Record<string, string | number | null | undefined>): string {
    return this.i18n.t(key, params);
  }
}

@Pipe({ name: 'lt', pure: false })
export class LocalizedTextPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(value: LocalizedText | null | undefined): string {
    return this.i18n.text(value);
  }
}

// Formatting is done from en-US output and re-punctuated for Bosnian, because not every browser
// ships 'bs' locale data (headless Chromium does not) – the result must never depend on that.
const enFormatters = new Map<number, Intl.NumberFormat>();
export function formatNumber(value: number, lang: string, digits = 0): string {
  let f = enFormatters.get(digits);
  if (!f) {
    f = new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    enFormatters.set(digits, f);
  }
  const en = f.format(value);
  return lang === 'bs-BA' ? en.replace(/[,.]/g, (c) => (c === ',' ? '.' : ',')) : en;
}

function compactNumber(value: number, lang: string): string {
  const abs = Math.abs(value);
  const bs = lang === 'bs-BA';
  if (abs >= 1e6) return formatNumber(value / 1e6, lang, 1) + (bs ? ' mil.' : 'M');
  if (abs >= 1e3) return formatNumber(value / 1e3, lang, abs >= 1e5 ? 0 : 1) + (bs ? ' hilj.' : 'K');
  return formatNumber(value, lang, 0);
}

/** 1.234,56 KM (bs) / BAM 1,234.56 (en); EUR as € in both. */
export function formatMoney(cents: Cents | null | undefined, lang: string, currency: Currency = 'BAM', compact = false): string {
  if (cents === null || cents === undefined) return '—';
  const amount = cents / 100;
  const n = compact ? compactNumber(amount, lang) : formatNumber(amount, lang, 2);
  if (lang === 'bs-BA') return `${n} ${currency === 'BAM' ? 'KM' : '€'}`;
  return currency === 'BAM' ? `BAM ${n}` : `€${n}`;
}

@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(cents: Cents | null | undefined, currency: Currency = 'BAM', compact = false): string {
    return formatMoney(cents, this.i18n.lang(), currency, compact);
  }
}

@Pipe({ name: 'num', pure: false })
export class NumberPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(value: number | null | undefined, digits = 0): string {
    if (value === null || value === undefined) return '—';
    return formatNumber(value, this.i18n.lang(), digits);
  }
}

@Pipe({ name: 'date' })
export class DatePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatDate(value);
  }
}

@Pipe({ name: 'datetime' })
export class DateTimePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatDateTime(value);
  }
}

/** Relative time ("prije 2 h" / "2 h ago"). */
@Pipe({ name: 'ago', pure: false })
export class AgoPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(iso: string): string {
    const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (minutes < 1) return this.i18n.t('common.justNow');
    if (minutes < 60) return this.i18n.t('common.minutesAgo', { n: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 24) return this.i18n.t('common.hoursAgo', { n: hours });
    return this.i18n.t('common.daysAgo', { n: Math.round(hours / 24) });
  }
}

export const I18N_PIPES = [
  TranslatePipe,
  LocalizedTextPipe,
  MoneyPipe,
  NumberPipe,
  DatePipe,
  DateTimePipe,
  AgoPipe,
] as const;
