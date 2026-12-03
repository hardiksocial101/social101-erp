import "server-only";

import { prisma } from "@/lib/prisma";

/** Adds an in-app notification for each of these people, leaving out whoever caused it. */
export async function notify(
  employeeIds: (string | null | undefined)[],
  notification: { type: string; title: string; body?: string; link: string },
  exceptEmployeeId?: string
) {
  const ids = [...new Set(employeeIds.filter((id): id is string => Boolean(id) && id !== exceptEmployeeId))];
  if (ids.length === 0) return;
  const employees = await prisma.employee.findMany({
    where: { id: { in: ids }, status: { not: "EXITED" } },
    select: { userId: true },
  });
  if (employees.length === 0) return;
  await prisma.notification.createMany({
    data: employees.map(({ userId }) => ({
      userId,
      type: notification.type,
      title: notification.title.slice(0, 190),
      body: notification.body?.slice(0, 500),
      link: notification.link,
    })),
  });
}

/** Who signs off a client's work: its team leader and account manager, or managers and admins if neither is set. */
export async function contentSignOffIds(client: { accountManagerId: string | null; teamLeaderId: string | null }) {
  const named = [client.teamLeaderId, client.accountManagerId].filter((id): id is string => Boolean(id));
  if (named.length) return named;
  const managers = await prisma.employee.findMany({
    where: { user: { role: { in: ["ADMIN", "MANAGER"] } } },
    select: { id: true },
  });
  return managers.map((m) => m.id);
}
