"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { record, nameOf } from "@/lib/audit";
import { emailPayslips } from "@/lib/payslip-mail";
import { mailConfigured } from "@/lib/mail";
import { getSettings } from "@/lib/settings";
import { redirect } from "next/navigation";
import { z } from "zod";
import { notify } from "@/lib/notify";
import { computePay, monthLabel, type Breakdown } from "@/lib/payroll";
import { buildPayslip, payrollCandidates, payrollRules, requirePayroll } from "@/lib/payroll-data";
import { salaryRecord, slipRecord } from "@/lib/pay-records";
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
  const session = await requirePayroll();
  const validated = SalarySchema.safeParse(Object.fromEntries(formData));
  if (!validated.success) return { error: firstError(validated.error) };
  const v = validated.data;
  if (!(await prisma.employee.findUnique({ where: { id: employeeId } }))) return { error: "Employee not found." };

  // A new record each time, so earlier months keep the salary that applied then.
  await prisma.salaryStructure.create({
    data: await salaryRecord({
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
    }),
  });
  await record(session, "SALARY", `Saved a salary for ${await nameOf(employeeId)}`);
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
  const session = await requirePayroll();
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
  await record(session, "SALARY", "Changed the payroll deduction rules");
  revalidatePath("/payroll");
  return { ok: true };
}

export async function createRun(_state: PayrollState, formData: FormData): Promise<PayrollState> {
  const session = await requirePayroll();
  const match = String(formData.get("month") ?? "").match(/^(20\d{2})-(0[1-9]|1[0-2])$/);
  if (!match) return { error: "Pick a month." };
  const [year, month] = [Number(match[1]), Number(match[2])];

  const existing = await prisma.payrollRun.findUnique({ where: { month_year: { month, year } } });
  if (existing) redirect(`/payroll/runs/${existing.id}`);

  const { ready } = await payrollCandidates(year, month);
  if (ready.length === 0) return { error: "No one has a salary set up for that month yet." };
  const slips = [];
  for (const employee of ready) slips.push({ employeeId: employee.id, ...(await slipRecord(await buildPayslip(employee, year, month))) });

  const run = await prisma.payrollRun.create({ data: { month, year, payslips: { create: slips } } });
  await record(session, "SALARY", `Prepared payroll for ${monthLabel(year, month)}`);
  revalidatePath("/payroll");
  redirect(`/payroll/runs/${run.id}`);
}

/** Re-reads salaries, rules and attendance. Bonus, TDS and other deductions typed by hand are kept. */
export async function recalculateRun(runId: string) {
  const session = await requirePayroll();
  const run = await prisma.payrollRun.findUnique({ where: { id: runId }, include: { payslips: true } });
  if (!run || run.status !== "DRAFT") return;
  const { ready } = await payrollCandidates(run.year, run.month);
  for (const employee of ready) {
    const old = run.payslips.find((p) => p.employeeId === employee.id);
    const data = await slipRecord(await buildPayslip(employee, run.year, run.month, old && { bonus: old.bonus, tds: old.tds, otherDeduction: old.otherDeduction }));
    await prisma.payslip.upsert({
      where: { payrollRunId_employeeId: { payrollRunId: runId, employeeId: employee.id } },
      update: data,
      create: { payrollRunId: runId, employeeId: employee.id, ...data },
    });
  }
  await prisma.payslip.deleteMany({ where: { payrollRunId: runId, employeeId: { notIn: ready.map((e) => e.id) } } });
  await record(session, "SALARY", `Recalculated payroll for ${monthLabel(run.year, run.month)}`);
  revalidatePath(`/payroll/runs/${runId}`);
}

const AdjustSchema = z.object({ lopDays: money.max(31), bonus: money, tds: money, otherDeduction: money });

export async function adjustPayslip(payslipId: string, _state: PayrollState, formData: FormData): Promise<PayrollState> {
  const session = await requirePayroll();
  const validated = AdjustSchema.safeParse(Object.fromEntries(formData));
  if (!validated.success) return { error: firstError(validated.error) };

  const slip = await prisma.payslip.findUnique({ where: { id: payslipId }, include: { payrollRun: true } });
  if (!slip) return { error: "Payslip not found." };
  if (slip.payrollRun.status !== "DRAFT") return { error: "This month is finalised. Reopen it to make changes." };

  const breakdown = JSON.parse(slip.breakdown) as Breakdown;
  const pay = computePay(breakdown.salary, await payrollRules(), breakdown.daysInMonth, validated.data);
  const result = await prisma.payslip.updateMany({
    where: { id: payslipId, payrollRun: { status: "DRAFT" } },
    data: await slipRecord({
      ...validated.data,
      lopDays: pay.lopDays,
      grossPay: pay.grossPay,
      deductions: pay.deductions,
      netPay: pay.netPay + slip.reimbursements,
      breakdown: JSON.stringify({ ...breakdown, earnings: pay.earnings, deductionLines: pay.deductionLines, employer: pay.employer }),
    }),
  });
  if (result.count === 0) return { error: "This month is finalised." };
  await record(session, "SALARY", `Adjusted the payslip of ${await nameOf(slip.employeeId)}`);
  revalidatePath(`/payroll/slips/${payslipId}`);
  revalidatePath(`/payroll/runs/${slip.payrollRunId}`);
  return { ok: true };
}

export async function setRunStatus(runId: string, to: "FINAL" | "PAID" | "DRAFT") {
  const session = await requirePayroll();
  const from = { FINAL: "DRAFT", PAID: "FINAL", DRAFT: "FINAL" }[to];
  if (!from) return;
  // Reopening a finalised month is for admins only.
  if (to === "DRAFT" && session.role !== "ADMIN") return;
  const slips = await prisma.payslip.findMany({ where: { payrollRunId: runId } });
  const claimsOf = (s: (typeof slips)[number]) => (JSON.parse(s.breakdown) as Breakdown).claims ?? [];
  if (to === "FINAL") {
    // Every claim on a payslip must still be approved and unpaid, or the figures are out of date.
    const ids = slips.flatMap((s) => claimsOf(s).map((c) => c.id));
    const still = await prisma.reimbursement.count({ where: { id: { in: ids }, status: "APPROVED", payslipId: null } });
    if (still !== ids.length) return;
  }

  const result = await prisma.payrollRun.updateMany({ where: { id: runId, status: from }, data: { status: to } });
  if (result.count === 0) return;
  const month = await prisma.payrollRun.findUniqueOrThrow({ where: { id: runId } });
  await record(session, "SALARY", `Marked payroll for ${monthLabel(month.year, month.month)} as ${to.toLowerCase()}`);

  const slipIds = slips.map((s) => s.id);
  if (to === "FINAL") {
    for (const s of slips) {
      await prisma.reimbursement.updateMany({ where: { id: { in: claimsOf(s).map((c) => c.id) } }, data: { payslipId: s.id } });
    }
  } else if (to === "DRAFT") {
    await prisma.reimbursement.updateMany({ where: { payslipId: { in: slipIds } }, data: { payslipId: null, status: "APPROVED" } });
  } else if (to === "PAID") {
    await prisma.reimbursement.updateMany({ where: { payslipId: { in: slipIds } }, data: { status: "PAID" } });
  }

  if (to === "FINAL") {
    const run = await prisma.payrollRun.findUniqueOrThrow({ where: { id: runId }, include: { payslips: true } });
    const emailing = mailConfigured() && (await getSettings()).emailNotifications;
    for (const slip of run.payslips) {
      // When email is on, the payslip itself is sent below, so the plain notification isn't emailed too.
      await notify([slip.employeeId], { type: "PAYSLIP", title: `Your payslip for ${monthLabel(run.year, run.month)} is ready`, link: `/payroll/slips/${slip.id}` }, undefined, { email: false });
    }
    if (emailing) after(() => emailPayslips(run.payslips.map((p) => p.id)));
  }
  revalidatePath(`/payroll/runs/${runId}`);
  revalidatePath("/payroll");
}

export async function deleteRun(runId: string) {
  const session = await requirePayroll();
  await prisma.payrollRun.deleteMany({ where: { id: runId, status: "DRAFT" } });
  await record(session, "DELETED", "Deleted a draft payroll run");
  revalidatePath("/payroll");
  redirect("/payroll");
}
