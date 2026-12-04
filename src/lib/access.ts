import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { apiAccount } from "@/lib/chat";
import { verifySession } from "@/lib/dal";
import { ADJUSTABLE_KEYS, FIXED, readChanges, roleCan, type ModuleKey } from "@/lib/modules";
import type { Role } from "@/lib/session";
import { getSettings } from "@/lib/settings";

/** The modules this role may open right now. */
export const allowedModules = cache(async (role: Role) => {
  const changes = readChanges((await getSettings()).moduleAccess);
  return [...ADJUSTABLE_KEYS, ...(Object.keys(FIXED) as ModuleKey[])].filter((key) => roleCan(role, key, changes));
});

export async function canOpen(role: Role, key: ModuleKey) {
  return (await allowedModules(role)).includes(key);
}

/**
 * For pages and server actions that belong to a module: sends anyone without it back to the
 * dashboard. Every page and action says which module it is, so hiding a menu entry is never the
 * only thing keeping someone out.
 */
export async function requireModule(...keys: ModuleKey[]) {
  const session = await verifySession();
  const allowed = await allowedModules(session.role);
  if (!keys.every((key) => allowed.includes(key))) redirect("/dashboard");
  return session;
}

/** The same check for file and data routes, which answer rather than redirect. */
export async function moduleAccount(key: ModuleKey) {
  const account = await apiAccount();
  return account && (await canOpen(account.role, key)) ? account : null;
}
