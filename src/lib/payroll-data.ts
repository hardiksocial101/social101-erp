import "server-only";

import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { FIXED, isPayrollRole } from "@/lib/modules";
import { leaveStartMonth } from "@/lib/leave-ledger";
import { monthHours } from "@/lib/month-hours";
import { computePay, monthBounds, type Adjustments, type Breakdown, type Salary } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/lib/session";

export function canRunPayroll(role: Role) {
  return isPayrollRole(role);
}

/** Everyone who runs payroll, and so approves claims. */
export async function payrollIds() {
  return (await prisma.employee.findMany({ where: { status: { not: "EXITED" }, user: { role: { in: FIXED.payroll.roles } } }, select: { id: true } })).map((p) => p.id);
}

/** For payroll pages and actions: sends anyone without access back to the dashboard. */
export async function requirePayroll() {
  const session = await verifySession();
  if (!canRunPayroll(session.role)) redirect("/dashboard");
  return session;
}

export async function payrollRules() {
  return prisma.companySettings.upsert({ where: { id: "singleton" }, update: {}, create: { id: "singleton", name: "Social101" } });
}

export function toSalary(s: { basic: number; hra: number; allowances: string; pfApplies: boolean; esiApplies: boolean; ptApplies: boolean }): Salary {
  const allowances = JSON.parse(s.allowances || "{}") as { special?: number };
  return { basic: s.basic, hra: s.hra, special: allowances.special ?? 0, pfApplies: s.pfApplies, esiApplies: s.esiApplies, ptApplies: s.ptApplies };
}

export function salaryDefaults(s: { deductions: string }) {
  const d = JSON.parse(s.deductions || "{}") as { tds?: number };
  return { tds: d.tds ?? 0 };
}

/** Unpaid days from the records: absences, half days, unpaid leave, and days outside employment. */
export async function unpaidDays(
  employee: { id: string; dateOfJoining: Date; dateOfExit: Date | null },
  year: number,
  month: number
) {
  const { start, end, days } = monthBounds(year, month);
  const [attendance, unpaidLeave] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { employeeId: employee.id, date: { gte: start, lte: end }, status: { in: ["ABSENT", "HALF_DAY"] } },
    }),
    prisma.leaveRequest.findMany({
      where: { employeeId: employee.id, status: "APPROVED", leaveType: { isPaid: false }, startDate: { lte: end }, endDate: { gte: start } },
    }),
  ]);

  // Each calendar day is counted once, however many records mention it.
  const unpaid = new Map<number, number>();
  const mark = (date: Date, value: number) => unpaid.set(date.getUTCDate(), Math.max(unpaid.get(date.getUTCDate()) ?? 0, value));
  for (const a of attendance) mark(a.date, a.status === "HALF_DAY" ? 0.5 : 1);
  for (const leave of unpaidLeave) {
    for (let d = new Date(Math.max(leave.startDate.getTime(), start.getTime())); d <= end && d <= leave.endDate; d.setUTCDate(d.getUTCDate() + 1)) {
      if (d.getUTCDay() !== 0) mark(d, 1);
    }
  }
  for (let day = 1; day <= days; day++) {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date < employee.dateOfJoining || (employee.dateOfExit && date > employee.dateOfExit)) mark(date, 1);
  }
  return [...unpaid.values()].reduce((sum, v) => sum + v, 0);
}

/** Everyone who was employed during the month and has a salary that had started by its end. */
export async function payrollCandidates(year: number, month: number) {
  const { start, end } = monthBounds(year, month);
  const employees = await prisma.employee.findMany({
    where: { dateOfJoining: { lte: end }, OR: [{ dateOfExit: null }, { dateOfExit: { gte: start } }] },
    include: { department: true, salaryStructures: { where: { effectiveFrom: { lte: end } }, orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }], take: 1 } },
    orderBy: { firstName: "asc" },
  });
  return {
    ready: employees.filter((e) => e.salaryStructures.length > 0),
    missing: employees.filter((e) => e.salaryStructures.length === 0 && e.status !== "EXITED"),
  };
}

export async function buildPayslip(
  employee: Awaited<ReturnType<typeof payrollCandidates>>["ready"][number],
  year: number,
  month: number,
  keep?: Partial<Adjustments>
) {
  const structure = employee.salaryStructures[0];
  const salary = toSalary(structure);
  const rules = await payrollRules();
  const { days } = monthBounds(year, month);
  // From the start month, pay follows hours: the unpaid share of the month's target hours becomes
  // the same share of its days. Earlier months keep counting absent days.
  const key = `${year}-${String(month).padStart(2, "0")}`;
  const hours = key >= (await leaveStartMonth()) ? (await monthHours([employee.id], key)).get(employee.id) : undefined;
  const fromHours = hours ? Math.round(days * (1 - hours.share) * 100) / 100 : undefined;
  const adjust: Adjustments = {
    lopDays: keep?.lopDays ?? fromHours ?? (await unpaidDays(employee, year, month)),
    bonus: keep?.bonus ?? 0,
    tds: keep?.tds ?? salaryDefaults(structure).tds,
    otherDeduction: keep?.otherDeduction ?? 0,
  };
  const pay = computePay(salary, rules, days, adjust);
  // Approved claims not yet paid. They are money owed back, so no deductions apply to them.
  const claims = (
    await prisma.reimbursement.findMany({ where: { employeeId: employee.id, status: "APPROVED", payslipId: null }, orderBy: { spentOn: "asc" } })
  ).map((c) => ({ id: c.id, label: c.description.slice(0, 80), amount: Math.round(c.amount) }));
  const reimbursements = claims.reduce((t, c) => t + c.amount, 0);
  const breakdown: Breakdown = {
    salary,
    daysInMonth: days,
    earnings: pay.earnings,
    deductionLines: pay.deductionLines,
    employer: pay.employer,
    claims,
    ...(hours && { hours: { worked: hours.worked, leave: hours.leave, penalty: hours.penalty, paid: hours.paid, target: hours.monthTarget, unpaidLeaveDays: hours.unpaidLeaveDays } }),
    employee: {
      name: `${employee.firstName} ${employee.lastName}`,
      code: employee.employeeCode,
      designation: employee.designation,
      department: employee.department?.name ?? "",
    },
  };
  return { ...adjust, lopDays: pay.lopDays, grossPay: pay.grossPay, deductions: pay.deductions, netPay: pay.netPay + reimbursements, reimbursements, breakdown: JSON.stringify(breakdown) };
}
