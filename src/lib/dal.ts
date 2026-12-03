import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/account";
import { getSession, type Role } from "@/lib/session";

// The cookie only says who signed in. Status and role are read fresh on every request,
// so deactivating someone or changing their role takes effect immediately.
export const verifySession = cache(async () => {
  const session = await getSession();
  if (!session?.userId) {
    redirect("/login");
  }
  const account = await currentAccount({ userId: session.userId, version: session.version });
  if (!account) {
    redirect("/session-ended");
  }
  return account;
});

/** Redirects to /dashboard if the session role isn't in `allowed`. Use in page/layout server components. */
export async function requireRole(allowed: Role[]) {
  const session = await verifySession();
  if (!allowed.includes(session.role)) {
    redirect("/dashboard");
  }
  return session;
}

/** Non-redirecting check for conditionally rendering UI (e.g. hide an "Approve" button). */
export function canApproveLeaveFor(session: { role: Role; employeeId: string }, requestApproverCandidateId: string) {
  if (session.role === "ADMIN" || session.role === "HR") return true;
  if (session.role === "MANAGER" && session.employeeId === requestApproverCandidateId) return true;
  return false;
}
