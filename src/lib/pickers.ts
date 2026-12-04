import "server-only";

import { clientScope } from "@/lib/client-scope";
import { awayNotes } from "@/lib/availability";
import { isFinanceRole } from "@/lib/modules";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

/**
 * Clients this person can raise work for: their own, or all of them for an admin. Screens about
 * money pass `billing`, which lets accountants choose any client.
 */
export async function workClients(session: SessionPayload, { billing = false } = {}) {
  const clients = await prisma.client.findMany({
    where: { status: { not: "CHURNED" }, AND: [billing && isFinanceRole(session.role) ? {} : clientScope(session)] },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return clients.map((c) => ({ id: c.id, label: c.name }));
}

export async function peopleOptions() {
  const people = await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, orderBy: { firstName: "asc" } });
  const away = await awayNotes();
  return people.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}${e.designation ? ` · ${e.designation}` : ""}${away.has(e.id) ? ` · ${away.get(e.id)}` : ""}` }));
}
