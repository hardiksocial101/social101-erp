import type { Role } from "@/lib/session";

/** ADMIN is exempt from daily todo/report requirements; everyone else is gated. */
export function requiresDailyGating(role: Role) {
  return role !== "ADMIN";
}
