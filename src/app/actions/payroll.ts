"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/dal";
import { notify } from "@/lib/notify";
import { computePay, monthLabel, type Breakdown } from "@/lib/payroll";
import { buildPayslip, payrollCandidates, payrollRules } from "@/lib/payroll-data";
import { prisma } from "@/lib/prisma";

export type PayrollState = { error?: string; ok?: boolean } | undefined;

const money = z.coerce.number().min(0, "Amounts can't be negative.").max(100_000_000);
const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Invalid input.";

const SalarySchema = z.object({
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the date this salary starts."),
  basic: money.refine((n) => n > 0, "Enter the basic salary."),
  hra: money,
  special: money,
  tds: money,
});

export async function saveSalary(employeeId: string, _state: PayrollState, formData: FormData): Promise<PayrollState> {
  await requireRole(["ADMIN", "HR"]);
  const validated = SalarySchema.safeParse(Object.fromEntries(formData));
  if (!validated.success) return { error: firstError(validated.error) };
  const v = validated.data;
  if (!(await prisma.employee.findUnique({ where: { id: employeeId } }))) return { error: "Employee not found." };

  // A new record each time, so earlier months keep the salary that applied then.
  await prisma.salaryStructure.create({
    data: {
      employeeId,
      effectiveFrom: new Date(v.effectiveFrom),
      basic: v.basic,
      hra: v.hra,
      allowances: JSON.stringify({ special: v.special }),
      deductions: JSON.stringify({ tds: v.tds }),
      ctc: (v.basic + v.hra + v.special) * 12,
      pfApplies: formData.get("pfApplies") === "on",
      esiApplies: formData.get("esiApplies") === "on",
      ptApplies: formData.get("ptApplies") === "on",
    },
  });
  revalidatePath(`/payroll/salary/${employeeId}`);
  revalidatePath("/payroll");
  return { ok: true };
}

const RulesSchema = z.object({
  pfRate: money.max(100),
  pfWageCap: money,
  esiEmployeeRate: money.max(100),
  esiEmployerRate: money.max(100),
  esiWageLimit: money,
  ptThreshold: money,
  ptAmount: money,
});

export async function saveRules(_state: PayrollState, formData: FormData): Promise<PayrollState> {
  await requireRole(["ADMIN", "HR"]);
  const validated = RulesSchema.safeParse(Object.fromEntries(formData));
  if (!validated.success) return { error: firstError(validated.error) };
  await payrollRules();
  await prisma.companySettings.update({
    where: { id: "singleton" },
    data: {
      ...validated.data,
      pfEnabled: formData.get("pfEnabled") === "on",
      esiEnabled: formData.get("esiEnabled") === "on",
      ptEnabled: formData.get("ptEnabled") === "on",
    },
  });
  revalidatePath("/payroll");
  return { ok: true };
}

export async function createRun(_state: PayrollState, formData: FormData): Promise<PayrollState> {
  await requireRole(["ADMIN", "HR"]);
  const match = String(formData.get("month") ?? "").match(/^(20\d{2})-(0[1-9]|1[0-2])$/);
  if (!match) return { error: "Pick a month." };
  const [year, month] = [Number(match[1]), Number(match[2])];

  const existing = await prisma.payrollRun.findUnique({ where: { month_year: { month, year } } });
  if (existing) redirect(`/payroll/runs/${existing.id}`);

  const { ready } = await payrollCandidates(year, month);
  if (ready.length === 0) return { error: "No one has a salary set up for that month yet." };
  const slips = [];
  for (const employee of ready) slips.push({ employeeId: employee.id, ...(await buildPayslip(employee, year, month)) });

  const run = await prisma.payrollRun.create({ data: { month, year, payslips: { create: slips } } });
  revalidatePath("/payroll");
  redirect(`/payroll/runs/${run.id}`);
}

/** Re-reads salaries, rules and attendance. Bonus, TDS and other deductions typed by hand are kept. */
export async function recalculateRun(runId: string) {
  await requireRole(["ADMIN", "HR"]);
  const run = await prisma.payrollRun.findUnique({ where: { id: runId }, include: { payslips: true } });
  if (!run || run.status !== "DRAFT") return;
  const { ready } = await payrollCandidates(run.year, run.month);
  for (const employee of ready) {
    const old = run.payslips.find((p) => p.employeeId === employee.id);
    const data = await buildPayslip(employee, run.year, run.month, old && { bonus: old.bonus, tds: old.tds, otherDeduction: old.otherDeduction });
    await prisma.payslip.upsert({
      where: { payrollRunId_employeeId: { payrollRunId: runId, employeeId: employee.id } },
      update: data,
      create: { payrollRunId: runId, employeeId: employee.id, ...data },
    });
  }
  await prisma.payslip.deleteMany({ where: { payrollRunId: runId, employeeId: { notIn: ready.map((e) => e.id) } } });
  revalidatePath(`/payroll/runs/${runId}`);
}

const AdjustSchema = z.object({ lopDays: money.max(31), bonus: money, tds: money, otherDeduction: money });

export async function adjustPayslip(payslipId: string, _state: PayrollState, formData: FormData): Promise<PayrollState> {
  await requireRole(["ADMIN", "HR"]);
  const validated = AdjustSchema.safeParse(Object.fromEntries(formData));
  if (!validated.success) return { error: firstError(validated.error) };

  const slip = await prisma.payslip.findUnique({ where: { id: payslipId }, include: { payrollRun: true } });
  if (!slip) return { error: "Payslip not found." };
  if (slip.payrollRun.status !== "DRAFT") return { error: "This month is finalised. Reopen it to make changes." };

  const breakdown = JSON.parse(slip.breakdown) as Breakdown;
  const pay = computePay(breakdown.salary, await payrollRules(), breakdown.daysInMonth, validated.data);
  const result = await prisma.payslip.updateMany({
    where: { id: payslipId, payrollRun: { status: "DRAFT" } },
    data: {
      ...validated.data,
      lopDays: pay.lopDays,
      grossPay: pay.grossPay,
      deductions: pay.deductions,
      netPay: pay.netPay,
      breakdown: JSON.stringify({ ...breakdown, earnings: pay.earnings, deductionLines: pay.deductionLines, employer: pay.employer }),
    },
  });
  if (result.count === 0) return { error: "This month is finalised." };
  revalidatePath(`/payroll/slips/${payslipId}`);
  revalidatePath(`/payroll/runs/${slip.payrollRunId}`);
  return { ok: true };
}

export async function setRunStatus(runId: string, to: "FINAL" | "PAID" | "DRAFT") {
  const session = await requireRole(["ADMIN", "HR"]);
  const from = { FINAL: "DRAFT", PAID: "FINAL", DRAFT: "FINAL" }[to];
  if (!from) return;
  // Reopening a finalised month is for admins only.
  if (to === "DRAFT" && session.role !== "ADMIN") return;
  const result = await prisma.payrollRun.updateMany({ where: { id: runId, status: from }, data: { status: to } });
  if (result.count === 0) return;

  if (to === "FINAL") {
    const run = await prisma.payrollRun.findUniqueOrThrow({ where: { id: runId }, include: { payslips: true } });
    for (const slip of run.payslips) {
      await notify([slip.employeeId], { type: "PAYSLIP", title: `Your payslip for ${monthLabel(run.year, run.month)} is ready`, link: `/payroll/slips/${slip.id}` });
    }
  }
  revalidatePath(`/payroll/runs/${runId}`);
  revalidatePath("/payroll");
}

export async function deleteRun(runId: string) {
  await requireRole(["ADMIN", "HR"]);
  await prisma.payrollRun.deleteMany({ where: { id: runId, status: "DRAFT" } });
  revalidatePath("/payroll");
  redirect("/payroll");
}
