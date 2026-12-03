import "server-only";

import type { Role } from "@/lib/session";
import { getSettings } from "@/lib/settings";

/** ADMIN is exempt from daily requirements; everyone else follows the rules chosen under Settings. */
export async function dailyPlanRequired(role: Role) {
  return role !== "ADMIN" && (await getSettings()).requireDailyPlan;
}

export async function dailyReportRequired(role: Role) {
  return role !== "ADMIN" && (await getSettings()).requireDailyReport;
}
