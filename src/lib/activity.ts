import "server-only";

import { ACTION_GROUPS, actionsIn } from "@/lib/audit-actions";

export type ActivityFilter = { group?: string; who?: string; from?: string; to?: string };

const day = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
// Days are Indian days.
const at = (v: string, end: boolean) => new Date(new Date(`${v}T00:00:00+05:30`).getTime() + (end ? 86_400_000 : 0));

export function activityWhere(f: ActivityFilter) {
  const from = day(f.from);
  const to = day(f.to);
  return {
    ...(f.group && ACTION_GROUPS.includes(f.group as (typeof ACTION_GROUPS)[number]) && { action: { in: actionsIn(f.group) } }),
    ...(f.who && { actorId: f.who }),
    ...((from || to) && { at: { ...(from && { gte: at(from, false) }), ...(to && { lt: at(to, true) }) } }),
  };
}
