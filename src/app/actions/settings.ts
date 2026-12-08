"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { record, nameOf } from "@/lib/audit";
import { requireRole } from "@/lib/dal";
import { mailConfigured, sendMail } from "@/lib/mail";
import { ADJUSTABLE_KEYS, ADJUSTABLE_ROLES, roleCan, type AccessChanges, ROLE_LABEL, PROTECTED_ROLES } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { UserRole } from "@/lib/validations/employee";
import { TIME } from "@/lib/work-hours";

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
  const session = await requireRole(["ADMIN"]);
  const v = CompanySchema.safeParse(Object.fromEntries(formData));
  if (!v.success) return { error: firstError(v.error) };
  await save({
    name: v.data.name,
    address: v.data.address || null,
    signatoryName: v.data.signatoryName || null,
    signatoryTitle: v.data.signatoryTitle || null,
  });
await record(session, "SETTINGS", "Changed the company details");
    return { ok: true };
}

export async function saveWorkRules(_state: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireRole(["ADMIN"]);
  const on = (name: string) => formData.get(name) === "on";
  const penalty = on("weeklyReportPenalty");
  const hours = Object.fromEntries(["weekdayStart", "weekdayEnd", "saturdayStart", "saturdayEnd"].map((name) => [name, String(formData.get(name) ?? "").trim()]));
  if (Object.values(hours).some((t) => !TIME.test(t))) return { error: "Enter a start and end time for weekdays and Saturday." };
  if (hours.weekdayEnd <= hours.weekdayStart || hours.saturdayEnd <= hours.saturdayStart) return { error: "Each day's hours must end after they start." };
  const current = await getSettings();
  await save({
    requireDailyPlan: on("requireDailyPlan"),
    requireDailyReport: on("requireDailyReport"),
    weeklyReportPenalty: penalty,
    requireTwoStep: on("requireTwoStep"),
    emailNotifications: on("emailNotifications"),
    birthdayWishes: on("birthdayWishes"),
    ...hours,
    autoCheckOut: on("autoCheckOut"),
    minDailyTodos: Math.min(Math.max(Math.round(Number(formData.get("minDailyTodos")) || 4), 1), 20),
    // Turning the penalty back on must not punish weeks that passed while it was off.
    ...(penalty && !current.weeklyReportPenalty && { weeklyPenaltyFrom: new Date() }),
  });
await record(session, "SETTINGS", "Changed the work rules");
    return { ok: true };
}

/** When the day can start, and whether people check in with their location at the office. */
export async function saveCheckInRules(_state: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireRole(["ADMIN"]);
  const earliestInTime = String(formData.get("earliestInTime") ?? "").trim();
  if (!TIME.test(earliestInTime)) return { error: "Enter the earliest in-time, like 09:30." };
  const coord = (name: string, limit: number) => {
    const raw = String(formData.get(name) ?? "").trim();
    const n = Number(raw);
    return raw && Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
  };
  const officeLat = coord("officeLat", 90);
  const officeLng = coord("officeLng", 180);
  if ((officeLat === null) !== (officeLng === null)) return { error: "Enter both the latitude and the longitude, or neither." };
  const locationCheckIn = formData.get("locationCheckIn") === "on";
  if (locationCheckIn && officeLat === null) return { error: "Set the office location first. Press \"Use this device's location\" while you're at the office." };
  const officeRadius = Math.min(Math.max(Math.round(Number(formData.get("officeRadius")) || 200), 50), 5000);
  await save({ earliestInTime, locationCheckIn, officeLat, officeLng, officeRadius });
  await record(session, "SETTINGS", `Changed check-in: earliest in-time ${earliestInTime}, location check-in ${locationCheckIn ? `on, within ${officeRadius} m of the office` : "off"}`, { alert: true });
  return { ok: true };
}

export async function saveModuleAccess(_state: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireRole(["ADMIN"]);
  // Only differences from the standard allocation are stored, so modules added later get theirs.
  const changes: AccessChanges = {};
  for (const role of ADJUSTABLE_ROLES) {
    for (const key of ADJUSTABLE_KEYS) {
      const wanted = formData.get(`${role}:${key}`) === "on";
      if (wanted !== roleCan(role, key, {})) (changes[role] ??= {})[key] = wanted;
    }
  }
  await save({ moduleAccess: Object.keys(changes).length ? JSON.stringify(changes) : null });
await record(session, "ACCESS", "Changed which modules roles can open", { alert: true });
    return { ok: true };
}

export async function resetModuleAccess() {
  const session = await requireRole(["ADMIN"]);
  await save({ moduleAccess: null });
  await record(session, "ACCESS", "Put module access back to standard");
}

export async function setUserRole(employeeId: string, _state: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireRole(["ADMIN"]);
  const role = z.enum(UserRole).safeParse(formData.get("role"));
  if (!role.success) return { error: "Choose a role." };
  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { userId: true } });
  if (!employee) return { error: "Person not found." };
  // So there is always at least one admin left to undo a mistake.
  if (employee.userId === session.userId) return { error: "Another admin has to change your role." };
  // Roles are read fresh on every request, so this applies from their next click.
  await prisma.user.update({ where: { id: employee.userId }, data: { role: role.data } });
  await record(session, "ACCESS", `Gave ${await nameOf(employeeId)} the ${ROLE_LABEL[role.data]} role`, { alert: PROTECTED_ROLES.includes(role.data) });
  revalidatePath("/", "layout");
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

const halfDays = (label: string) => z.coerce.number().min(0, label).max(10, label).refine((n) => Number.isInteger(n * 2), "Use whole or half days.");

const LeaveTypeSchema = z.object({
  name: text(60).min(1, "Enter a name."),
  code: text(8).min(1, "Enter a short code."),
  monthlyDays: halfDays("Use 0 to 10 days a month."),
});

export async function saveLeaveType(id: string | null, _state: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireRole(["ADMIN", "HR"]);
  const v = LeaveTypeSchema.safeParse(Object.fromEntries(formData));
  if (!v.success) return { error: firstError(v.error) };
  const data = {
    name: v.data.name,
    code: v.data.code.toUpperCase(),
    monthlyDays: v.data.monthlyDays,
    defaultDaysPerYear: Math.round(v.data.monthlyDays * 12), // for the yearly balances of months before monthly leave
    isPaid: formData.get("isPaid") === "on",
    active: formData.get("active") === "on",
  };
  const clash = await prisma.leaveType.findFirst({ where: { OR: [{ name: data.name }, { code: data.code }], ...(id && { NOT: { id } }) } });
  if (clash) return { error: "Another leave type already uses that name or code." };
  if (id) await prisma.leaveType.update({ where: { id }, data });
  else await prisma.leaveType.create({ data });
  await record(session, "SETTINGS", `${id ? "Changed" : "Added"} the leave type ${data.name}`);
  revalidatePath("/settings");
  revalidatePath("/leave");
  return { ok: true };
}

/** A person's own monthly days of each paid leave type. A blank box goes back to the standard figure. */
export async function saveLeaveAllowance(employeeId: string, _state: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireRole(["ADMIN", "HR"]);
  if (!(await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } }))) return { error: "Person not found." };
  const types = await prisma.leaveType.findMany({ where: { isPaid: true }, select: { id: true } });
  const days = halfDays("Use 0 to 10 days a month.");
  for (const type of types) {
    const raw = String(formData.get(`type:${type.id}`) ?? "").trim();
    if (!formData.has(`type:${type.id}`)) continue;
    const where = { employeeId_leaveTypeId: { employeeId, leaveTypeId: type.id } };
    if (!raw) {
      await prisma.leaveAllowance.deleteMany({ where: { employeeId, leaveTypeId: type.id } });
      continue;
    }
    const v = days.safeParse(raw);
    if (!v.success) return { error: firstError(v.error) };
    await prisma.leaveAllowance.upsert({ where, update: { monthlyDays: v.data }, create: { employeeId, leaveTypeId: type.id, monthlyDays: v.data } });
  }
  await record(session, "SETTINGS", `Changed the monthly leave of ${await nameOf(employeeId)}`);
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

/** The first month of monthly leave and of pay by hours. Earlier months keep the old day-based rules. */
export async function saveLeaveStart(_state: SettingsState, formData: FormData): Promise<SettingsState> {
  const session = await requireRole(["ADMIN"]);
  const month = String(formData.get("leaveFrom") ?? "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { error: "Choose a month." };
  await save({ leaveFrom: month });
  await record(session, "SETTINGS", `Set monthly leave and pay by hours to start from ${month}`, { alert: true });
  revalidatePath("/leave");
  revalidatePath("/payroll");
  return { ok: true };
}
