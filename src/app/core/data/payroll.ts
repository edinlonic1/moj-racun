import { Cents, PayrollLine } from './models';
import { percentOf } from './money';

// ILLUSTRATIVE FBiH-style payroll parameters. Not legally validated — rates and allowances change by law.
export const PAYROLL_PARAMS = {
  pensionEmployeePct: 17,
  healthEmployeePct: 12.5,
  unemploymentEmployeePct: 1.5,
  incomeTaxPct: 10,
  personalAllowance: 30000, // 300,00 KM basic personal allowance (demo value)
  employerContributionsPct: 10.5, // PIO 6% + health 4% + unemployment 0.5%
} as const;

export function calculatePayroll(employeeId: string, gross: Cents): PayrollLine {
  const p = PAYROLL_PARAMS;
  const pensionEmployee = percentOf(gross, p.pensionEmployeePct);
  const healthEmployee = percentOf(gross, p.healthEmployeePct);
  const unemploymentEmployee = percentOf(gross, p.unemploymentEmployeePct);
  const afterContrib = gross - pensionEmployee - healthEmployee - unemploymentEmployee;
  const taxBase = Math.max(0, afterContrib - p.personalAllowance);
  const incomeTax = percentOf(taxBase, p.incomeTaxPct);
  return {
    employeeId,
    gross,
    pensionEmployee,
    healthEmployee,
    unemploymentEmployee,
    personalAllowance: p.personalAllowance,
    taxBase,
    incomeTax,
    net: afterContrib - incomeTax,
    employerContributions: percentOf(gross, p.employerContributionsPct),
  };
}
