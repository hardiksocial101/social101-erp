import "server-only";

import { awayNotes } from "@/lib/availability";
import { isFinanceRole } from "@/lib/modules";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

/** Clients this person can raise work for: all of them for managers and accounts, otherwise the ones they're on. */
export async function workClients(session: SessionPayload) {
  const me = session.employeeId;
  const clients = await prisma.client.findMany({
    where: {
      status: { not: "CHURNED" },
      ...(!canManageClients(session.role) && !isFinanceRole(session.role) && { OR: [{ teamLeaderId: me }, { accountManagerId: me }, { allocations: { some: { employeeId: me } } }] }),
    },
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
