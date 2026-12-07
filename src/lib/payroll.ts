// How a month's pay is worked out. Pure functions: all rupee amounts are whole numbers.
import { formatHours } from "@/lib/work-hours";
export type PayrollRules = {
  pfEnabled: boolean;
  pfRate: number;
  pfWageCap: number;
  esiEnabled: boolean;
  esiEmployeeRate: number;
  esiEmployerRate: number;
  esiWageLimit: number;
  ptEnabled: boolean;
  ptThreshold: number;
  ptAmount: number;
};

export type Salary = {
  basic: number;
  hra: number;
  special: number;
  pfApplies: boolean;
  esiApplies: boolean;
  ptApplies: boolean;
};

export type Adjustments = { lopDays: number; bonus: number; tds: number; otherDeduction: number };

export type Line = { label: string; amount: number };

export function computePay(salary: Salary, rules: PayrollRules, daysInMonth: number, adjust: Adjustments) {
  const lopDays = Math.min(Math.max(adjust.lopDays, 0), daysInMonth);
  const share = (daysInMonth - lopDays) / daysInMonth;
  const basic = Math.round(salary.basic * share);
  const hra = Math.round(salary.hra * share);
  const special = Math.round(salary.special * share);
  const bonus = Math.round(adjust.bonus);

  const earnings: Line[] = [
    { label: "Basic", amount: basic },
    { label: "House rent allowance", amount: hra },
    { label: "Special allowance", amount: special },
    { label: "Bonus / incentive", amount: bonus },
  ].filter((l) => l.amount !== 0);
  const grossPay = basic + hra + special + bonus;

  const pfWage = Math.min(basic, rules.pfWageCap);
  const pf = rules.pfEnabled && salary.pfApplies ? Math.round((pfWage * rules.pfRate) / 100) : 0;
  // ESI eligibility depends on the agreed monthly wage, not on this month's attendance.
  const esiCovered = rules.esiEnabled && salary.esiApplies && salary.basic + salary.hra + salary.special <= rules.esiWageLimit;
  const roundUp = (n: number) => Math.ceil(Math.round(n * 100) / 100);
  const esi = esiCovered ? roundUp((grossPay * rules.esiEmployeeRate) / 100) : 0;
  const pt = rules.ptEnabled && salary.ptApplies && grossPay > rules.ptThreshold ? Math.round(rules.ptAmount) : 0;

  const deductionLines: Line[] = [
    { label: "Provident fund", amount: pf },
    { label: "ESI", amount: esi },
    { label: "Professional tax", amount: pt },
    { label: "TDS (income tax)", amount: Math.round(adjust.tds) },
    { label: "Other deductions", amount: Math.round(adjust.otherDeduction) },
  ].filter((l) => l.amount !== 0);
  const deductions = deductionLines.reduce((sum, l) => sum + l.amount, 0);

  const employer: Line[] = [
    { label: "Employer provident fund", amount: pf },
    { label: "Employer ESI", amount: esiCovered ? roundUp((grossPay * rules.esiEmployerRate) / 100) : 0 },
  ].filter((l) => l.amount !== 0);

  return { lopDays, earnings, deductionLines, employer, grossPay, deductions, netPay: Math.max(grossPay - deductions, 0) };
}

export type Breakdown = {
  salary: Salary;
  daysInMonth: number;
  earnings: Line[];
  deductionLines: Line[];
  employer: Line[];
  employee: { name: string; code: string; designation: string; department: string };
  claims?: { id: string; label: string; amount: number }[]; // approved reimbursements paid with this salary
  // From the month pay started following hours: what the unpaid days were worked out from, in minutes.
  hours?: { worked: number; leave: number; penalty: number; paid: number; target: number; unpaidLeaveDays: number };
};

export function monthBounds(year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return { start, end, days: end.getUTCDate() };
}

export function monthLabel(year: number, month: number) {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function rupees(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/** Spreadsheet programs run cells starting with these as formulas, so such text is neutralised. */
export function csvCell(value: string | number) {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** The hours behind a payslip's unpaid days, as label and value rows, for the payslip and its PDF. */
export function hoursRows(hours: Breakdown["hours"]): [string, string][] {
  if (!hours) return [];
  const rows: [string, string][] = [["Hours worked", formatHours(hours.worked)]];
  if (hours.leave) rows.push(["Paid leave", formatHours(hours.leave)]);
  if (hours.penalty) rows.push(["Missed weekly reports", `- ${formatHours(hours.penalty)}`]);
  rows.push(["Hours counted", `${formatHours(hours.paid)} of ${formatHours(hours.target)}`]);
  if (hours.unpaidLeaveDays) rows.push(["Leave beyond allowance", `${hours.unpaidLeaveDays} ${hours.unpaidLeaveDays === 1 ? "day" : "days"}`]);
  return rows;
}
