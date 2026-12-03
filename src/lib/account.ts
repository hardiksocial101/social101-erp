import "server-only";

import { prisma } from "@/lib/prisma";
import type { Role, SessionPayload } from "@/lib/session";

export function canSignIn(user: { status: string; employee: { status: string } | null }) {
  return user.status === "ACTIVE" && user.employee !== null && user.employee.status !== "EXITED";
}

/** The account as it is now, or null if it may no longer be used. */
export async function currentAccount(userId: string): Promise<SessionPayload | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { employee: true } });
  if (!user?.employee || !canSignIn(user)) return null;
  return {
    userId: user.id,
    employeeId: user.employee.id,
    role: user.role as Role,
    name: `${user.employee.firstName} ${user.employee.lastName}`,
  };
}
