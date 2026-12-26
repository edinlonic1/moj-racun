import { Cents, JournalLine, PayrollLine } from '../../core/data/models';
import { addDays } from '../../core/data/dates';

export interface RunTotals {
  gross: Cents;
  employeeContributions: Cents;
  taxBase: Cents;
  incomeTax: Cents;
  net: Cents;
  employer: Cents;
  /** total employer cost = gross + employer contributions */
  cost: Cents;
}

export function runTotals(lines: readonly PayrollLine[]): RunTotals {
  const t: RunTotals = { gross: 0, employeeContributions: 0, taxBase: 0, incomeTax: 0, net: 0, employer: 0, cost: 0 };
  for (const l of lines) {
    t.gross += l.gross;
    t.employeeContributions += l.pensionEmployee + l.healthEmployee + l.unemploymentEmployee;
    t.taxBase += l.taxBase;
    t.incomeTax += l.incomeTax;
    t.net += l.net;
    t.employer += l.employerContributions;
  }
  t.cost = t.gross + t.employer;
  return t;
}

/** Same posting scheme as the seed: D 5200 + D 5210 = C 4500 + C 4510 + C 4520. */
export function payrollJournalLines(t: RunTotals, period: string): JournalLine[] {
  const contributions = t.gross - t.net - t.incomeTax + t.employer;
  return [
    { accountCode: '5200', debit: t.gross, credit: 0, description: `Bruto plate ${period}` },
    { accountCode: '5210', debit: t.employer, credit: 0, description: 'Doprinosi poslodavca' },
    { accountCode: '4500', debit: 0, credit: t.net, description: 'Neto plate' },
    { accountCode: '4510', debit: 0, credit: t.incomeTax, description: 'Porez na dohodak' },
    { accountCode: '4520', debit: 0, credit: contributions, description: 'Doprinosi' },
  ];
}

/** Working days (Mon–Fri) in the inclusive range; weekends are not counted as absence days. */
export function absenceDays(from: string, to: string): number {
  if (to < from) return 0;
  let n = 0;
  for (let d = from, i = 0; d <= to && i < 400; d = addDays(d, 1), i++) {
    const wd = new Date(d + 'T12:00:00Z').getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}
