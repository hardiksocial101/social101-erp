import "server-only";

import { writingKey } from "@/lib/vault";
import { encryptText } from "@/lib/vault-core";

// Salary figures live in ordinary number columns until the data key is on. After that they are kept
// together in one encrypted field, and the columns hold zeroes. The database client reads either.

export type SalaryFigures = { basic: number; hra: number; ctc: number; allowances: string; deductions: string };
export type SlipFigures = { grossPay: number; deductions: number; netPay: number; bonus: number; tds: number; otherDeduction: number; breakdown: string };

export async function salaryRecord<T extends SalaryFigures>(data: T) {
  const key = await writingKey();
  if (!key) return { ...data, sealed: null };
  const { basic, hra, ctc, allowances, deductions } = data;
  return { ...data, basic: 0, hra: 0, ctc: 0, allowances: "{}", deductions: "{}", sealed: encryptText(JSON.stringify({ basic, hra, ctc, allowances, deductions }), key) };
}

export async function slipRecord<T extends SlipFigures>(data: T) {
  const key = await writingKey();
  if (!key) return { ...data, sealed: null };
  const { grossPay, deductions, netPay, bonus, tds, otherDeduction, breakdown } = data;
  return { ...data, grossPay: 0, deductions: 0, netPay: 0, bonus: 0, tds: 0, otherDeduction: 0, breakdown: "", sealed: encryptText(JSON.stringify({ grossPay, deductions, netPay, bonus, tds, otherDeduction, breakdown }), key) };
}
