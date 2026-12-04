"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/dal";
import { mailConfigured, sendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export type SettingsState = { error?: string; ok?: boolean } | undefined;

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters.`);
const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Invalid input.";

async function save(data: Record<string, unknown>) {
  await getSettings(); // makes sure the row exists
  await prisma.companySettings.update({ where: { id: "singleton" }, data });
  revalidatePath("/", "layout");
}

const CompanySchema = z.object({
  name: text(120).min(1, "Enter the company name."),
  address: text(500),
  signatoryName: text(100),
  signatoryTitle: text(100),
});

export async function saveCompany(_state: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireRole(["ADMIN"]);
  const v = CompanySchema.safeParse(Object.fromEntries(formData));
  if (!v.success) return { error: firstError(v.error) };
  await save({
    name: v.data.name,
    address: v.data.address || null,
    signatoryName: v.data.signatoryName || null,
    signatoryTitle: v.data.signatoryTitle || null,
  });
  return { ok: true };
}

export async function saveWorkRules(_state: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireRole(["ADMIN"]);
  const on = (name: string) => formData.get(name) === "on";
  const penalty = on("weeklyReportPenalty");
  const current = await getSettings();
  await save({
    requireDailyPlan: on("requireDailyPlan"),
    requireDailyReport: on("requireDailyReport"),
    weeklyReportPenalty: penalty,
    hrCanRunPayroll: on("hrCanRunPayroll"),
    requireTwoStep: on("requireTwoStep"),
    emailNotifications: on("emailNotifications"),
    birthdayWishes: on("birthdayWishes"),
    minDailyTodos: Math.min(Math.max(Math.round(Number(formData.get("minDailyTodos")) || 4), 1), 20),
    // Turning the penalty back on must not punish weeks that passed while it was off.
    ...(penalty && !current.weeklyReportPenalty && { weeklyPenaltyFrom: new Date() }),
  });
  return { ok: true };
}

export async function addDepartment(_state: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireRole(["ADMIN", "HR"]);
  const name = text(80).min(1, "Enter a name.").safeParse(formData.get("name") ?? "");
  if (!name.success) return { error: firstError(name.error) };
  if (await prisma.department.findUnique({ where: { name: name.data } })) return { error: "That department already exists." };
  await prisma.department.create({ data: { name: name.data } });
  revalidatePath("/settings");
  return { ok: true };
}

export async function removeDepartment(id: string) {
  await requireRole(["ADMIN", "HR"]);
  // Only empty departments can be removed.
  await prisma.department.deleteMany({ where: { id, employees: { none: {} } } });
  revalidatePath("/settings");
}

const LeaveTypeSchema = z.object({
  name: text(60).min(1, "Enter a name."),
  code: text(8).min(1, "Enter a short code."),
  days: z.coerce.number().int("Use whole days.").min(0).max(365),
});

export async function saveLeaveType(id: string | null, _state: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireRole(["ADMIN", "HR"]);
  const v = LeaveTypeSchema.safeParse(Object.fromEntries(formData));
  if (!v.success) return { error: firstError(v.error) };
  const data = { name: v.data.name, code: v.data.code.toUpperCase(), defaultDaysPerYear: v.data.days, isPaid: formData.get("isPaid") === "on" };
  const clash = await prisma.leaveType.findFirst({ where: { OR: [{ name: data.name }, { code: data.code }], ...(id && { NOT: { id } }) } });
  if (clash) return { error: "Another leave type already uses that name or code." };
  if (id) await prisma.leaveType.update({ where: { id }, data });
  else await prisma.leaveType.create({ data });
  revalidatePath("/settings");
  revalidatePath("/leave");
  return { ok: true };
}

export async function sendTestEmail(): Promise<{ error?: string; ok?: boolean; message?: string } | undefined> {
  const session = await requireRole(["ADMIN"]);
  if (!mailConfigured()) return { error: "Add SMTP_HOST, SMTP_USER and SMTP_PASS in the hosting settings first." };
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
  try {
    await sendMail({ to: user.email, subject: "Social101 ERP test email", text: "Email notifications are working." });
  } catch (error) {
    return { error: `Couldn't send: ${error instanceof Error ? error.message.slice(0, 200) : "unknown error"}` };
  }
  return { ok: true, message: `Sent to ${user.email}.` };
}
