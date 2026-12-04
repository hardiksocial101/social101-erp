import "server-only";

import { dateOnly } from "@/lib/date";
import { addAds, noAds, type AdTotals } from "@/lib/meta/numbers";
import { prisma } from "@/lib/prisma";

const DAY = 86_400_000;
const shift = (d: Date, days: number) => new Date(d.getTime() + days * DAY);
const monthStart = (d: Date, back = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1));

export const RANGES = [
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["month", "This month"],
  ["last-month", "Last month"],
] as const;
export type RangeKey = (typeof RANGES)[number][0];

export type Period = { from: Date; to: Date; beforeFrom: Date; beforeTo: Date };

/** The days a range covers and the matching stretch before it. Rolling ranges end yesterday, the last full day. */
export function resolveRange(value: string | undefined): Period & { key: RangeKey } {
  const key = RANGES.find(([k]) => k === value)?.[0] ?? "30d";
  const today = dateOnly();
  if (key === "month") {
    const from = monthStart(today);
    const beforeFrom = monthStart(today, 1);
    const lastOfBefore = shift(from, -1);
    const beforeTo = new Date(Math.min(shift(beforeFrom, today.getUTCDate() - 1).getTime(), lastOfBefore.getTime()));
    return { key, from, to: today, beforeFrom, beforeTo };
  }
  if (key === "last-month") {
    const from = monthStart(today, 1);
    return { key, from, to: shift(monthStart(today), -1), beforeFrom: monthStart(today, 2), beforeTo: shift(from, -1) };
  }
  const days = key === "7d" ? 7 : 30;
  const from = shift(today, -days);
  return { key, from, to: shift(today, -1), beforeFrom: shift(from, -days), beforeTo: shift(from, -1) };
}

/** For the report form: last month is offered, and nothing later than yesterday can be picked. */
export function reportDates() {
  const today = dateOnly();
  return { lastMonth: shift(monthStart(today), -1).toISOString().slice(0, 10), yesterday: shift(today, -1).toISOString().slice(0, 10) };
}

export type CampaignLine = { assetId: string; campaignId: string; name: string; objective: string | null; status: string | null; totals: AdTotals };

export type AdGroup = {
  currency: string;
  totals: AdTotals;
  before: AdTotals;
  daily: { date: string; totals: AdTotals }[];
  campaigns: CampaignLine[];
  byAsset: Map<string, { totals: AdTotals; before: AdTotals }>;
};

/** Ad numbers for these ad accounts, kept apart by currency because rupees and dollars don't add up. */
export async function adGroups(assets: { id: string; currency: string | null }[], period: Period) {
  const ids = assets.map((a) => a.id);
  if (!ids.length) return [];
  const [rows, campaigns] = await Promise.all([
    prisma.metaAdDay.findMany({ where: { assetId: { in: ids }, date: { gte: period.beforeFrom, lte: period.to } } }),
    prisma.metaCampaign.findMany({ where: { assetId: { in: ids } } }),
  ]);
  const currencyOf = new Map(assets.map((a) => [a.id, a.currency || "INR"]));
  const names = new Map(campaigns.map((c) => [`${c.assetId}|${c.externalId}`, c]));
  const groups = new Map<string, AdGroup & { dayMap: Map<string, AdTotals>; lines: Map<string, CampaignLine> }>();
  const group = (currency: string) => {
    let g = groups.get(currency);
    if (!g) {
      const dayMap = new Map<string, AdTotals>();
      for (let t = period.from.getTime(); t <= period.to.getTime(); t += DAY) dayMap.set(new Date(t).toISOString().slice(0, 10), noAds());
      groups.set(currency, (g = { currency, totals: noAds(), before: noAds(), daily: [], campaigns: [], byAsset: new Map(), dayMap, lines: new Map() }));
    }
    return g;
  };
  for (const asset of assets) group(asset.currency || "INR").byAsset.set(asset.id, { totals: noAds(), before: noAds() });
  for (const r of rows) {
    const g = group(currencyOf.get(r.assetId)!);
    const account = g.byAsset.get(r.assetId)!;
    if (r.date >= period.from) {
      addAds(g.totals, r);
      addAds(account.totals, r);
      const day = g.dayMap.get(r.date.toISOString().slice(0, 10));
      if (day) addAds(day, r);
      const key = `${r.assetId}|${r.campaignId}`;
      let line = g.lines.get(key);
      if (!line) {
        const c = names.get(key);
        g.lines.set(key, (line = { assetId: r.assetId, campaignId: r.campaignId, name: c?.name ?? r.campaignId, objective: c?.objective ?? null, status: c?.status ?? null, totals: noAds() }));
      }
      addAds(line.totals, r);
    } else if (r.date <= period.beforeTo) {
      addAds(g.before, r);
      addAds(account.before, r);
    }
  }
  return [...groups.values()]
    .map(({ dayMap, lines, ...g }): AdGroup => ({ ...g, daily: [...dayMap].map(([date, totals]) => ({ date, totals })), campaigns: [...lines.values()].sort((a, b) => b.totals.spend - a.totals.spend) }))
    // Rupees first; spends in different currencies can't be ranked against each other.
    .sort((a, b) => Number(b.currency === "INR") - Number(a.currency === "INR") || a.currency.localeCompare(b.currency));
}
