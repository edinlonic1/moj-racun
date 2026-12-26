import { Intent } from './types';

/** Lower-case, strip diacritics (č ć ž š đ), collapse punctuation. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9' ]+/g, ' ');
}

/** Each rule = list of keyword groups; ALL groups must match (a keyword matches at the start of a word). */
const RULES: [Exclude<Intent, 'unknown'>, string[][]][] = [
  ['least_profitable', [['najmanje', 'least', 'lowest', 'worst', 'najgor', 'nisk', 'slab'], ['profit', 'isplativ', 'zarad', 'margin']]],
  ['overdue_tasks', [['zadat', 'zadac', 'task'], ['kasn', 'overdue', 'prekora', 'istek', 'late', 'delay']]],
  ['unprocessed', [['neobrad', 'unprocess', 'nezaprim', 'cekaju', 'pending', 'backlog', 'most', 'najvis'], ['faktur', 'invoice', 'dokument', 'document']]],
  ['missing_documents', [['dokument', 'document', 'docs'], ['nisu', 'nije', 'not', 'haven', 'missing', 'nedostaj', 'without', 'bez', 'dostavil', 'submit', 'predal', 'poslal']]],
  ['recent_activity', [['aktivnost', 'activity', 'nedavn', 'recent', 'zadnj', 'latest', 'desil', 'happened']]],
  ['grants', [['poticaj', 'grant', 'subvenc', 'incentiv', 'poziv', 'funding', 'sredstv']]],
  ['tax_deadlines', [['rok', 'deadline', 'porez', 'poresk', 'tax', 'pdv', 'vat', 'prijav', 'due']]],
  ['financial_summary', [['finansij', 'financ', 'performans', 'sazm', 'summar', 'rezultat', 'profit', 'dobit', 'prihod', 'revenue', 'poslovanj']]],
];

export function detectIntent(question: string): Intent {
  const text = ' ' + normalize(question);
  const hit = (kw: string) => text.includes(' ' + kw);
  for (const [intent, groups] of RULES) if (groups.every((g) => g.some(hit))) return intent;
  return 'unknown';
}
