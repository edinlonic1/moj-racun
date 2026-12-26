import { daysBetween } from './dates';
import { Client, Grant, IsoDate } from './models';

// MojPoticaj demo matching rules. Deterministic and explainable: every point of the score has a reason.
// Production: rules come from extracted call criteria (see grant-radar) and are reviewed by a human.

export interface MatchReason {
  /** i18n key under 'grants.match.*' */
  key: string;
  params?: Record<string, string | number>;
}

export interface MatchResult {
  grantId: string;
  clientId: string;
  /** 0–100 */
  score: number;
  /** All hard criteria satisfied. */
  eligible: boolean;
  reasons: MatchReason[];
  missing: MatchReason[];
  /** i18n key under 'grants.next.*' */
  nextAction: string;
}

export type GrantStatus = 'open' | 'closing_soon' | 'closed' | 'upcoming';

export function grantStatus(
  g: Pick<Grant, 'deadline' | 'publishedAt'>,
  today: IsoDate,
): GrantStatus {
  if (g.publishedAt > today) return 'upcoming';
  const left = daysBetween(today, g.deadline);
  if (left < 0) return 'closed';
  return left <= 14 ? 'closing_soon' : 'open';
}

export function matchGrant(grant: Grant, client: Client, today: IsoDate): MatchResult {
  const e = grant.eligibility;
  const reasons: MatchReason[] = [];
  const missing: MatchReason[] = [];
  let total = 0;
  let got = 0;
  const check = (weight: number, ok: boolean, okReason: MatchReason, missReason: MatchReason) => {
    total += weight;
    if (ok) {
      got += weight;
      reasons.push(okReason);
    } else missing.push(missReason);
  };
  const age = Number(today.slice(0, 4)) - client.foundedYear;

  check(
    20,
    e.entities.includes(client.entity),
    { key: 'entity', params: { entity: client.entity } },
    { key: 'entityMiss' },
  );
  if (e.cantons)
    check(
      15,
      e.cantons.includes(client.canton),
      { key: 'canton', params: { canton: client.canton } },
      { key: 'cantonMiss' },
    );
  if (e.municipalities)
    check(
      15,
      e.municipalities.includes(client.municipality),
      { key: 'municipality', params: { city: client.municipality } },
      { key: 'municipalityMiss', params: { list: e.municipalities.join(', ') } },
    );
  if (e.industries)
    check(20, e.industries.includes(client.industry), { key: 'industry' }, { key: 'industryMiss' });
  if (e.legalForms)
    check(
      10,
      e.legalForms.includes(client.legalForm),
      { key: 'legalForm' },
      { key: 'legalFormMiss' },
    );
  if (e.sizes) check(10, e.sizes.includes(client.size), { key: 'size' }, { key: 'sizeMiss' });
  if (e.minEmployees !== null)
    check(
      10,
      client.employeesCount >= e.minEmployees,
      { key: 'employees', params: { n: client.employeesCount } },
      { key: 'employeesMiss', params: { n: e.minEmployees } },
    );
  if (e.maxEmployees !== null)
    check(
      5,
      client.employeesCount <= e.maxEmployees,
      { key: 'employeesMax' },
      { key: 'employeesMaxMiss', params: { n: e.maxEmployees } },
    );
  if (e.minBusinessAgeYears !== null)
    check(
      10,
      age >= e.minBusinessAgeYears,
      { key: 'age', params: { n: age } },
      { key: 'ageMiss', params: { n: e.minBusinessAgeYears } },
    );
  if (e.maxBusinessAgeYears !== null)
    check(
      10,
      age <= e.maxBusinessAgeYears,
      { key: 'young', params: { n: age } },
      { key: 'youngMiss', params: { n: e.maxBusinessAgeYears } },
    );
  if (e.womenOwned) check(15, client.ownerGender === 'f', { key: 'women' }, { key: 'womenMiss' });
  if (e.youthOwned) check(15, client.ownerAge <= 35, { key: 'youth' }, { key: 'youthMiss' });
  if (e.vatRegisteredRequired)
    check(5, client.vatNumber !== null, { key: 'vat' }, { key: 'vatMiss' });

  const status = grantStatus(grant, today);
  const eligible = missing.length === 0 && status !== 'closed';
  let score = total ? Math.round((got / total) * 100) : 100;
  if (status === 'closed') score = Math.min(score, 40);

  const nextAction =
    status === 'closed'
      ? 'closed'
      : !eligible
        ? 'reviewMissing'
        : status === 'closing_soon'
          ? 'actNow'
          : 'startApplication';
  return { grantId: grant.id, clientId: client.id, score, eligible, reasons, missing, nextAction };
}

/** Matches for one client, best first. */
export function matchesForClient(
  grants: readonly Grant[],
  client: Client,
  today: IsoDate,
): MatchResult[] {
  return grants.map((g) => matchGrant(g, client, today)).sort((a, b) => b.score - a.score);
}
