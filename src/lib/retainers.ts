import "server-only";

import { prisma } from "@/lib/prisma";

/** Retainers waiting for an admin, oldest first. */
export function pendingRetainers(clientId?: string) {
  return prisma.retainerRequest.findMany({
    where: { status: "PENDING", ...(clientId && { clientId }) },
    include: { client: { select: { name: true } }, requestedBy: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: "asc" },
  });
}

export async function adminIds() {
  return (await prisma.employee.findMany({ where: { status: { not: "EXITED" }, user: { role: "ADMIN" } }, select: { id: true } })).map((p) => p.id);
}
