import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { notify } from "@/lib/notify";
import { record } from "@/lib/audit";
import { canSignIn } from "@/lib/account";
import { dateOnly } from "@/lib/date";
import { rememberDevice, isKnownDevice } from "@/lib/known-device";
import { clearPendingLogin, setPendingLogin } from "@/lib/pending-login";
import { prisma } from "@/lib/prisma";
import { createSession, deleteSession, type Role } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { newTotpSecret } from "@/lib/totp";
import { sealSecret } from "@/lib/vault";
import { needsTwoStep, sessionLimits, TWO_STEP_ROLES } from "@/lib/sign-in-rules";

/**
 * After the first check (a password, or Google): an authenticator code where one is set up or
 * required, then the session. Shared, so both ways in meet exactly the same rules.
 */
export async function continueSignIn(user: { id: string; role: string; sessionVersion: number; totpEnabledAt: Date | null }): Promise<never> {
  await deleteSession();
  const pending = { pendingUserId: user.id, version: user.sessionVersion };
  if (user.totpEnabledAt) {
    await setPendingLogin({ ...pending, verified: false });
    redirect("/login/verify");
  }
  if (needsTwoStep(user.role as Role, (await getSettings()).requireTwoStep)) {
    await prisma.user.update({ where: { id: user.id }, data: { totpPendingSecret: await sealSecret(newTotpSecret()) } });
    await setPendingLogin({ ...pending, verified: false });
    redirect("/login/authenticator");
  }
  // Two-step sign-in is optional and this person hasn't turned it on.
  await setPendingLogin({ ...pending, verified: true });
  return completeSignIn(user.id);
}

/**
 * Last step, once every required factor has been checked by the caller: choose a new password if
 * needed, otherwise start the session.
 */
export async function completeSignIn(userId: string): Promise<never> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { employee: true } });
  if (!user?.employee || !canSignIn(user)) redirect("/login");
  if (!user.totpEnabledAt && needsTwoStep(user.role as Role, (await getSettings()).requireTwoStep)) redirect("/login");
  if (user.mustChangePassword) redirect("/login/new-password");

  await startSession(user.id);
  const known = await isKnownDevice(user.id);
  const me = { employeeId: user.employee.id, name: `${user.employee.firstName} ${user.employee.lastName}` };
  await record(me, "SIGN_IN", known ? "Signed in" : "Signed in from a new browser");
  if (!known && TWO_STEP_ROLES.includes(user.role as Role)) {
    await notify([me.employeeId], { type: "SECURITY", title: "New sign-in to your account", body: "If this wasn't you, change your password and tell an admin.", link: "/account" });
  }
  await rememberDevice(user.id);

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
  // Sign-ins that have run out are cleared as new ones are made.
  const limits = sessionLimits(user.role as Role);
  await prisma.userSession.deleteMany({ where: { userId, OR: [{ lastSeenAt: { lt: new Date(Date.now() - limits.idle) } }, { createdAt: { lt: new Date(Date.now() - limits.longest) } }] } });
  const device = await prisma.userSession.create({ data: { userId, device: (await headers()).get("user-agent")?.slice(0, 180) ?? null } });
  await createSession({
    sid: device.id,
    userId: user.id,
    employeeId: user.employee!.id,
    role: user.role as Role,
    name: `${user.employee!.firstName} ${user.employee!.lastName}`,
    version: user.sessionVersion,
  });
}
