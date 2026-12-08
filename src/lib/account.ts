import "server-only";

import { dateOnly } from "@/lib/date";
import { recordInTime } from "@/lib/in-time";
import { prisma } from "@/lib/prisma";
import type { Role, SessionPayload } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { needsTwoStep, sessionLimits } from "@/lib/sign-in-rules";

export function canSignIn(user: { status: string; employee: { status: string } | null }) {
  return user.status === "ACTIVE" && user.employee !== null && user.employee.status !== "EXITED";
}

/**
 * The account as it is now, or null if this session may no longer be used: the account was
 * deactivated, its sign-in details were reset or changed elsewhere, this device signed out or sat
 * idle too long, or two-step sign-in is compulsory for the role and isn't set up.
 *
 * Pass `active` when the person did something; background checks must not keep a session alive.
 */
export async function currentAccount(session: { userId: string; version?: number; sid?: string }, { active = false } = {}): Promise<SessionPayload | null> {
  const user = await prisma.user.findUnique({ where: { id: session.userId }, include: { employee: true } });
  if (!user?.employee || !canSignIn(user)) return null;
  if (user.mustChangePassword || user.sessionVersion !== (session.version ?? 0)) return null;
  const role = user.role as Role;
  if (!user.totpEnabledAt && needsTwoStep(role, (await getSettings()).requireTwoStep)) return null;
  const device = session.sid ? await prisma.userSession.findUnique({ where: { id: session.sid } }) : null;
  if (!device || device.userId !== user.id) return null;
  const now = Date.now();
  const limits = sessionLimits(role);
  if (now - device.lastSeenAt.getTime() > limits.idle || now - device.createdAt.getTime() > limits.longest) {
    await prisma.userSession.deleteMany({ where: { id: device.id } });
    return null;
  }
  if (active && now - device.lastSeenAt.getTime() > 60_000) {
    await prisma.userSession.updateMany({ where: { id: device.id }, data: { lastSeenAt: new Date(now) } });
    // People stay signed in, so the first use of the app on a working day is their in-time
    // (unless they check in with their location instead; see in-time.ts).
    await recordInTime(user.employee.id, { at: new Date(now), auto: true });
    // While someone is checked in, their last use of the app is where a forgotten check-out ends.
    await prisma.attendanceRecord.updateMany({ where: { employeeId: user.employee.id, date: dateOnly(), checkIn: { not: null }, checkOut: null }, data: { lastActiveAt: new Date(now) } });
  }
  return {
    userId: user.id,
    employeeId: user.employee.id,
    role,
    name: `${user.employee.firstName} ${user.employee.lastName}`,
    version: user.sessionVersion,
    sid: device.id,
  };
}
