import { TaxRule } from '../../core/data/models';

/** Two validity ranges overlap if they share at least one day (validTo null = open ended). */
export function rangesOverlap(
  aFrom: string,
  aTo: string | null,
  bFrom: string,
  bTo: string | null,
): boolean {
  return (aTo === null || bFrom <= aTo) && (bTo === null || aFrom <= bTo);
}

export type TaxRuleError = 'range' | 'overlap' | null;

/** Validates a dated rule against the existing ones: valid range and no overlap for the same code. */
export function validateTaxRule(
  candidate: Pick<TaxRule, 'id' | 'code' | 'validFrom' | 'validTo'>,
  all: readonly TaxRule[],
): TaxRuleError {
  if (candidate.validTo !== null && candidate.validTo < candidate.validFrom) return 'range';
  const clash = all.some(
    (r) =>
      r.id !== candidate.id &&
      r.code === candidate.code &&
      rangesOverlap(candidate.validFrom, candidate.validTo, r.validFrom, r.validTo),
  );
  return clash ? 'overlap' : null;
}
