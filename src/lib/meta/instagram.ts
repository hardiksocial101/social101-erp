import "server-only";

import { graph, MetaError } from "@/lib/meta/graph";
import { IG_METRICS, type IgMetric, type IgTotals } from "@/lib/meta/numbers";

const DAY = 86_400_000;
/** Meta answers for at most this many days at a time. */
const WINDOW = 30;
/** Counts of different people, which can't be added up across windows. */
const UNIQUE: IgMetric[] = ["reach", "accounts_engaged"];

/** The moment an Indian calendar day begins, as Meta wants it. */
export const unix = (day: Date) => Math.floor(day.getTime() / 1000) - 19_800;

type Insight = { name: string; total_value?: { value?: number }; values?: { value?: number; end_time?: string }[] };

export const insightValue = (i: Insight) => i.total_value?.value ?? i.values?.[0]?.value;

/**
 * Meta refuses the whole request when it doesn't offer one of the measures; then each is asked
 * alone and the missing one is left out. Anything else, a missing permission included, is an error:
 * blank figures must never pass for real ones. `skip` lists further codes to treat as "not offered".
 */
export async function insights(path: string, metrics: readonly string[], params: Record<string, string | number> = {}, skip: number[] = []): Promise<Insight[]> {
  try {
    return (await graph<{ data?: Insight[] }>(path, { ...params, metric: metrics.join(",") })).data ?? [];
  } catch (error) {
    if (!(error instanceof MetaError) || (error.code !== 100 && !skip.includes(error.code ?? 0))) throw error;
    if (metrics.length === 1) return [];
    const found: Insight[] = [];
    for (const metric of metrics) found.push(...(await insights(path, [metric], params, skip)));
    return found;
  }
}

async function windowTotals(igId: string, metrics: IgMetric[], from: Date, to: Date): Promise<IgTotals> {
  const rows = await insights(`${igId}/insights`, metrics, { period: "day", metric_type: "total_value", since: unix(from), until: unix(new Date(to.getTime() + DAY)) });
  const totals: IgTotals = {};
  for (const row of rows) {
    const value = insightValue(row);
    if (typeof value === "number") totals[row.name as IgMetric] = value;
  }
  return totals;
}

/**
 * Totals for the days from `from` to `to`, both included. Over more than 30 days the counts of
 * different people cover the last 30 only, and `uniqueDays` says so.
 */
export async function periodTotals(igId: string, from: Date, to: Date) {
  const all = IG_METRICS.map(([key]) => key);
  const days = Math.round((to.getTime() - from.getTime()) / DAY) + 1;
  if (days <= WINDOW) return { totals: await windowTotals(igId, all, from, to), uniqueDays: days };
  const totals: IgTotals = {};
  const additive = all.filter((m) => !UNIQUE.includes(m));
  for (let start = from.getTime(); start <= to.getTime(); start += WINDOW * DAY) {
    const part = await windowTotals(igId, additive, new Date(start), new Date(Math.min(start + (WINDOW - 1) * DAY, to.getTime())));
    for (const [key, value] of Object.entries(part)) totals[key as IgMetric] = (totals[key as IgMetric] ?? 0) + value;
  }
  Object.assign(totals, await windowTotals(igId, UNIQUE, new Date(to.getTime() - (WINDOW - 1) * DAY), to));
  return { totals, uniqueDays: WINDOW };
}
