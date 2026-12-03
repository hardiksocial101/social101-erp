import "server-only";

import { redirect } from "next/navigation";
import { canSignIn } from "@/lib/account";
import { dateOnly } from "@/lib/date";
import { clearPendingLogin } from "@/lib/pending-login";
import { prisma } from "@/lib/prisma";
import { createSession, type Role } from "@/lib/session";
import { getSettings } from "@/lib/settings";

/**
 * Last step, once every required factor has been checked by the caller: choose a new password if
 * needed, otherwise start the session.
 */
export async function completeSignIn(userId: string): Promise<never> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { employee: true } });
  if (!user?.employee || !canSignIn(user)) redirect("/login");
  if (!user.totpEnabledAt && (await getSettings()).requireTwoStep) redirect("/login");
  if (user.mustChangePassword) redirect("/login/new-password");

  await startSession(user.id);

  // First login of the day is the employee's in-time; later logins never overwrite it.
  const today = dateOnly();
  const key = { employeeId_date: { employeeId: user.employee.id, date: today } };
  const existing = await prisma.attendanceRecord.findUnique({ where: key });
  if (!existing?.checkIn) {
    await prisma.attendanceRecord.upsert({
      where: key,
      update: { checkIn: new Date(), status: "PRESENT" },
      create: { employeeId: user.employee.id, date: today, checkIn: new Date(), status: "PRESENT" },
    });
  }

  await clearPendingLogin();
  redirect("/dashboard");
}

export async function startSession(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { employee: true } });
  await createSession({
    userId: user.id,
    employeeId: user.employee!.id,
    role: user.role as Role,
    name: `${user.employee!.firstName} ${user.employee!.lastName}`,
    version: user.sessionVersion,
  });
}
