import "server-only";

import type { Action } from "@/lib/audit-actions";
import { clientIp } from "@/lib/login-throttle";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

type Actor = { employeeId?: string | null; name: string };

/**
 * Writes one line in the activity log. With `alert`, the other admins are told as well. A problem
 * here is reported but never undoes or blocks what the person was doing.
 */
export async function record(who: Actor, action: Action, summary: string, { alert = false } = {}) {
  try {
    await prisma.activityLog.create({
      data: { actorId: who.employeeId ?? null, actorName: who.name.slice(0, 150), action, summary: summary.slice(0, 180), ip: (await clientIp()).slice(0, 45) },
    });
    if (alert) {
      const admins = await prisma.employee.findMany({ where: { status: { not: "EXITED" }, user: { role: "ADMIN" } }, select: { id: true } });
      await notify(admins.map((a) => a.id), { type: "SECURITY", title: `${who.name}: ${summary}`.slice(0, 180), link: "/settings/activity" }, who.employeeId ?? undefined);
    }
  } catch (error) {
    console.error("Activity not recorded:", error instanceof Error ? error.message : error);
  }
}

/** A person's name for a log line. */
export async function nameOf(employeeId: string) {
  const e = await prisma.employee.findUnique({ where: { id: employeeId }, select: { firstName: true, lastName: true } });
  return e ? `${e.firstName} ${e.lastName}` : "someone";
}
