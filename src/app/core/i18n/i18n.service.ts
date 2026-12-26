import { Injectable, computed, effect, signal } from '@angular/core';
import { Lang, LocalizedText } from '../data/models';

type Dict = { [key: string]: string | Dict };
const KEY = 'mojracun.lang';
export const LANGS: Lang[] = ['bs-BA', 'en-US'];

/**
 * Runtime translations from assets/i18n/{lang}.json (generated from /i18n/{lang}/*.json by scripts/build-i18n.mjs).
 * Switching language is a signal change: no reload, every template re-renders.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly dicts = signal<Partial<Record<Lang, Dict>>>({});
  readonly lang = signal<Lang>((localStorage.getItem(KEY) as Lang | null) ?? 'bs-BA');
  readonly isBs = computed(() => this.lang() === 'bs-BA');

  constructor() {
    effect(() => {
      const l = this.lang();
      localStorage.setItem(KEY, l);
      document.documentElement.lang = l === 'bs-BA' ? 'bs' : 'en';
    });
  }

  async load(): Promise<void> {
    const entries = await Promise.all(
      LANGS.map(async (l) => {
        const res = await fetch(`assets/i18n/${l}.json`);
        if (!res.ok) throw new Error(`Missing translations for ${l}`);
        return [l, (await res.json()) as Dict] as const;
      }),
    );
    this.dicts.set(Object.fromEntries(entries));
  }

  setLang(lang: Lang): void {
    this.lang.set(lang);
  }

  toggle(): void {
    this.lang.update((l) => (l === 'bs-BA' ? 'en-US' : 'bs-BA'));
  }

  /** Translate a dotted key; `{name}` placeholders are replaced from params. Missing keys render the key itself. */
  t(key: string, params?: Record<string, string | number | null | undefined>): string {
    const dict = this.dicts()[this.lang()];
    let node: string | Dict | undefined = dict;
    for (const part of key.split('.')) {
      node = typeof node === 'object' ? node[part] : undefined;
      if (node === undefined) break;
    }
    if (typeof node !== 'string') return key;
    return params ? node.replace(/\{(\w+)\}/g, (_, p: string) => String(params[p] ?? '')) : node;
  }

  /** Pick the active language from content data. */
  text(value: LocalizedText | null | undefined): string {
    if (!value) return '';
    return this.isBs() ? value.bs : value.en;
  }

  has(key: string): boolean {
    return this.t(key) !== key;
  }
}
