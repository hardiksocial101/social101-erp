import "server-only";

import { dateOnly, formatDate } from "@/lib/date";
import { graph } from "@/lib/meta/graph";
import { periodTotals } from "@/lib/meta/instagram";
import { change, count, money, rates } from "@/lib/meta/numbers";
import type { AdsSnapshot, SocialSnapshot, Snapshot } from "@/lib/meta/report-types";
import { adGroups, type Period } from "@/lib/meta/stats";
import { staleIds, syncAssets } from "@/lib/meta/sync";
import { prisma } from "@/lib/prisma";

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The days a weekly or monthly report covers, and the week or month before. Null if none have finished. */
export function reportPeriod(cadence: "WEEKLY" | "MONTHLY", start: Date): Period | null {
  const monthly = cadence === "MONTHLY";
  const end = monthly ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)) : new Date(start.getTime() + 6 * DAY);
  const to = new Date(Math.min(end.getTime(), dateOnly().getTime() - DAY));
  if (to < start) return null;
  const days = Math.round((to.getTime() - start.getTime()) / DAY);
  const beforeFrom = monthly ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1)) : new Date(start.getTime() - 7 * DAY);
  const unfinished = to < end;
  // A finished period is compared with the whole one before; an unfinished one with as many days.
  const beforeTo = unfinished ? new Date(beforeFrom.getTime() + days * DAY) : new Date(start.getTime() - DAY);
  return { from: start, to, beforeFrom, beforeTo };
}

async function adsSnapshot(clientId: string, period: Period): Promise<AdsSnapshot> {
  const assets = await prisma.metaAsset.findMany({ where: { clientId, kind: "AD_ACCOUNT" }, orderBy: { name: "asc" } });
  const accounts: AdsSnapshot["accounts"] = [];
  for (const asset of assets) {
    const [group] = await adGroups([asset], period);
    if (!group || (!group.totals.spend && !group.before.spend)) continue;
    // People reached can't be added up from daily figures, so it is asked for the whole period.
    const reach = await graph<{ data?: { reach?: string }[] }>(`act_${asset.externalId}/insights`, { fields: "reach", time_range: JSON.stringify({ since: iso(period.from), until: iso(period.to) }) })
      .then((r) => (r.data?.[0]?.reach ? Number(r.data[0].reach) : null))
      .catch(() => null);
    accounts.push({
      name: asset.name,
      currency: group.currency,
      totals: group.totals,
      before: group.before,
      reach,
      daily: group.daily.map((d) => ({ date: d.date, spend: Math.round(d.totals.spend * 100) / 100 })),
      campaigns: group.campaigns.filter((c) => c.totals.spend > 0 || c.totals.impressions > 0).slice(0, 25).map((c) => ({ name: c.name, totals: c.totals })),
    });
  }
  return { kind: "ADS", from: iso(period.from), to: iso(period.to), accounts };
}

async function socialSnapshot(clientId: string, period: Period): Promise<SocialSnapshot> {
  const assets = await prisma.metaAsset.findMany({ where: { clientId, kind: "INSTAGRAM" }, orderBy: { name: "asc" } });
  const accounts: SocialSnapshot["accounts"] = [];
  const days = Math.round((period.to.getTime() - period.from.getTime()) / DAY) + 1;
  for (const asset of assets) {
    const now = await periodTotals(asset.externalId, period.from, period.to);
    const before = await periodTotals(asset.externalId, period.beforeFrom, period.beforeTo);
    const followersOn = (day: Date) => prisma.igDay.findFirst({ where: { assetId: asset.id, date: { lte: day, gte: new Date(day.getTime() - 7 * DAY) }, followers: { not: null } }, orderBy: { date: "desc" } });
    // Followers are noted each time numbers are fetched, so the change is known only once there is history.
    const [end, start] = [await followersOn(new Date(period.to.getTime() + DAY)), await followersOn(period.from)];
    const reach = await prisma.igDay.findMany({ where: { assetId: asset.id, date: { gte: period.from, lte: period.to }, reach: { not: null } }, orderBy: { date: "asc" } });
    const posts = await prisma.igMedia.findMany({ where: { assetId: asset.id, postedAt: { gte: new Date(period.from.getTime() - 19_800_000), lt: new Date(period.to.getTime() + DAY - 19_800_000) } } });
    posts.sort((a, b) => (b.views ?? b.reach ?? b.likes) - (a.views ?? a.reach ?? a.likes));
    accounts.push({
      username: asset.name,
      followers: end?.followers ?? asset.followers,
      followerChange: end && start && end.date > start.date ? end.followers! - start.followers! : null,
      totals: now.totals,
      before: before.totals,
      uniqueDays: now.uniqueDays,
      days,
      reach: reach.map((r) => ({ date: iso(r.date), value: r.reach! })),
      posts: posts.slice(0, 6).map((p) => ({ type: p.type, caption: (p.caption ?? "").slice(0, 160), permalink: p.permalink, postedAt: p.postedAt.toISOString(), views: p.views, reach: p.reach, likes: p.likes, comments: p.comments, saves: p.saves, shares: p.shares })),
      postCount: posts.length,
    });
  }
  return { kind: "SOCIAL", from: iso(period.from), to: iso(period.to), accounts };
}

/** Fetches anything out of date, then gathers the period's figures. */
export async function buildSnapshot(clientId: string, area: "ADS" | "SOCIAL", period: Period): Promise<{ snapshot: Snapshot | null; problems: string[] }> {
  const where = { clientId, kind: area === "ADS" ? "AD_ACCOUNT" : "INSTAGRAM" };
  await syncAssets(staleIds(await prisma.metaAsset.findMany({ where })));
  // An account that is broken or half fetched would silently leave figures out of the report.
  const problems = (await prisma.metaAsset.findMany({ where })).flatMap((a) =>
    a.syncError ? [`${a.name}: ${a.syncError}`] : !a.syncedAt || a.syncStartedAt ? [`${a.name} is still being fetched. Try again in a minute.`] : []
  );
  if (problems.length) return { snapshot: null, problems };
  return { snapshot: area === "ADS" ? await adsSnapshot(clientId, period) : await socialSnapshot(clientId, period), problems };
}

const against = (now: number | undefined, before: number | undefined, label: string) => {
  const c = change(now, before);
  return c === null || c === 0 ? "" : ` (${c > 0 ? "up" : "down"} ${Math.abs(c)}% on the ${label} before)`;
};

/** A plain factual summary to start from. The team edits it before the client sees it. */
export function draftSummary(s: Snapshot, cadence: "WEEKLY" | "MONTHLY") {
  const unit = cadence === "MONTHLY" ? "month" : "week";
  const span = `${formatDate(new Date(s.from))} to ${formatDate(new Date(s.to))}`;
  if (s.kind === "ADS") {
    const lines = s.accounts.map((a) => {
      const t = a.totals;
      const r = rates(t);
      const results = [
        t.leads ? `${count(t.leads)} leads${against(t.leads, a.before.leads, unit)}, costing ${money(r.costPerLead, a.currency, true)} each` : "",
        t.conversations ? `${count(t.conversations)} chats started${against(t.conversations, a.before.conversations, unit)}, costing ${money(r.costPerConversation, a.currency, true)} each` : "",
        t.purchases ? `${count(t.purchases)} purchases worth ${money(t.purchaseValue, a.currency)}` : "",
      ].filter(Boolean);
      const best = [...a.campaigns].sort((x, y) => y.totals.leads + y.totals.conversations + y.totals.purchases - (x.totals.leads + x.totals.conversations + x.totals.purchases))[0];
      return [
        `${a.name}: ${money(t.spend, a.currency)} spent${against(t.spend, a.before.spend, unit)}, shown ${count(t.impressions)} times${a.reach ? ` to ${count(a.reach)} people` : ""}, with ${count(t.linkClicks)} link clicks.`,
        results.length ? `Results: ${results.join("; ")}.` : "",
        best && best.totals.leads + best.totals.conversations + best.totals.purchases > 0 ? `Most results came from "${best.name}".` : "",
      ].filter(Boolean).join(" ");
    });
    return [`Paid ads, ${span}.`, ...(lines.length ? lines : ["No ad spend was recorded in this period."])].join("\n\n");
  }
  const lines = s.accounts.map((a) => {
    const t = a.totals;
    const top = a.posts[0];
    return [
      `@${a.username}: ${count(t.views)} views${against(t.views, a.before.views, unit)} and ${count(t.reach)} accounts reached${a.uniqueDays < a.days ? ` in the last ${a.uniqueDays} days` : ""}, with ${count(t.total_interactions)} interactions${against(t.total_interactions, a.before.total_interactions, unit)}.`,
      a.followers === null ? "" : `Followers: ${count(a.followers)}${a.followerChange === null ? "" : ` (${a.followerChange >= 0 ? "+" : ""}${count(a.followerChange)})`}.`,
      `${a.postCount} ${a.postCount === 1 ? "post" : "posts"} went out.${top?.views ? ` The most watched, on ${formatDate(new Date(top.postedAt))}, had ${count(top.views)} views.` : ""}`,
    ].filter(Boolean).join(" ");
  });
  return [`Instagram, ${span}.`, ...lines].join("\n\n");
}

/** Whether there is anything to report on. */
export const isEmpty = (s: Snapshot) => s.accounts.length === 0;
