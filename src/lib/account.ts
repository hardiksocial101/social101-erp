import "server-only";

import { prisma } from "@/lib/prisma";
import type { Role, SessionPayload } from "@/lib/session";

export function canSignIn(user: { status: string; employee: { status: string } | null }) {
  return user.status === "ACTIVE" && user.employee !== null && user.employee.status !== "EXITED";
}

/**
 * The account as it is now, or null if this session may no longer be used: the account was
 * deactivated, two-step sign-in was reset, or the password was changed elsewhere.
 */
export async function currentAccount(session: { userId: string; version?: number }): Promise<SessionPayload | null> {
  const user = await prisma.user.findUnique({ where: { id: session.userId }, include: { employee: true } });
  if (!user?.employee || !canSignIn(user)) return null;
  if (!user.totpEnabledAt || user.mustChangePassword || user.sessionVersion !== (session.version ?? 0)) return null;
  return {
    userId: user.id,
    employeeId: user.employee.id,
    role: user.role as Role,
    name: `${user.employee.firstName} ${user.employee.lastName}`,
    version: user.sessionVersion,
  };
}
