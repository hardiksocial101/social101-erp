import "server-only";

import { dateOnly } from "@/lib/date";
import { graph, graphList, MetaError, metaReady } from "@/lib/meta/graph";
import { insights, insightValue, periodTotals, unix } from "@/lib/meta/instagram";
import { adTotalsFrom, type IgSaved } from "@/lib/meta/numbers";
import { prisma } from "@/lib/prisma";

// Bringing numbers from Meta into the database. Safe to run again: each run replaces what it covers.

const DAY = 86_400_000;
const HISTORY = 90; // days fetched the first time
const REVISED = 28; // recent days Meta may still adjust
export const STALE_AFTER = 6 * 3_600_000;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const ago = (days: number) => new Date(dateOnly().getTime() - days * DAY);
const chunks = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

type Asset = { id: string; kind: string; externalId: string; syncedAt: Date | null };

/** Currencies Meta counts in whole units; the rest in hundredths. */
const WHOLE = new Set(["CLP", "COP", "CRC", "HUF", "ISK", "IDR", "JPY", "KRW", "PYG", "TWD", "VND"]);

async function syncAdAccount(asset: Asset) {
  const account = `act_${asset.externalId}`;
  const info = await graph<{ name?: string; currency?: string }>(account, { fields: "name,currency" });
  const currency = info.currency || "INR";
  const gap = asset.syncedAt ? Math.ceil((Date.now() - asset.syncedAt.getTime()) / DAY) + 3 : HISTORY;
  const since = ago(Math.min(Math.max(gap, REVISED), HISTORY) - 1);

  const listed = await graphList<{ id: string; name: string; objective?: string; effective_status?: string; daily_budget?: string; lifetime_budget?: string }>(`${account}/campaigns`, {
    fields: "id,name,objective,effective_status,daily_budget,lifetime_budget",
    limit: 200,
  });
  const rows = await graphList<Record<string, unknown> & { campaign_id: string; campaign_name?: string; objective?: string; date_start: string }>(`${account}/insights`, {
    level: "campaign",
    time_increment: 1,
    time_range: JSON.stringify({ since: iso(since), until: iso(dateOnly()) }),
    fields: "campaign_id,campaign_name,objective,spend,impressions,clicks,inline_link_clicks,actions,action_values",
    limit: 500,
  });

  const budget = (v?: string) => (v && Number(v) > 0 ? Number(v) / (WHOLE.has(currency) ? 1 : 100) : null);
  const campaigns = new Map(
    listed.map((c) => [c.id, { externalId: c.id, name: c.name.slice(0, 190), objective: c.objective ?? null, status: c.effective_status ?? null, dailyBudget: budget(c.daily_budget), lifetimeBudget: budget(c.lifetime_budget) }])
  );
  // Archived and deleted campaigns aren't listed but still spent money.
  for (const r of rows) {
    if (!campaigns.has(r.campaign_id)) campaigns.set(r.campaign_id, { externalId: r.campaign_id, name: (r.campaign_name ?? r.campaign_id).slice(0, 190), objective: r.objective ?? null, status: null, dailyBudget: null, lifetimeBudget: null });
  }
  const days = new Map(rows.map((r) => [`${r.campaign_id}|${r.date_start}`, { assetId: asset.id, campaignId: r.campaign_id, date: new Date(r.date_start), ...adTotalsFrom(r) }]));
  const kept = await prisma.metaCampaign.findMany({ where: { assetId: asset.id } });
  // A campaign that spent earlier but is no longer listed keeps its name.
  for (const c of kept) if (!campaigns.has(c.externalId)) campaigns.set(c.externalId, { externalId: c.externalId, name: c.name, objective: c.objective, status: null, dailyBudget: c.dailyBudget, lifetimeBudget: c.lifetimeBudget });

  await prisma.$transaction([
    prisma.metaCampaign.deleteMany({ where: { assetId: asset.id } }),
    ...chunks([...campaigns.values()], 200).map((part) => prisma.metaCampaign.createMany({ data: part.map((c) => ({ assetId: asset.id, ...c })) })),
    prisma.metaAdDay.deleteMany({ where: { assetId: asset.id, date: { gte: since } } }),
    ...chunks([...days.values()], 200).map((part) => prisma.metaAdDay.createMany({ data: part })),
  ]);
  return { name: info.name?.slice(0, 190), currency };
}

type Media = { id: string; caption?: string; media_type?: string; media_product_type?: string; permalink?: string; timestamp: string; like_count?: number; comments_count?: number };

async function syncInstagram(asset: Asset) {
  const id = asset.externalId;
  const profile = await graph<{ username?: string; followers_count?: number }>(id, { fields: "username,followers_count" });
  const today = dateOnly();
  const followers = profile.followers_count ?? null;
  await prisma.igDay.upsert({ where: { assetId_date: { assetId: asset.id, date: today } }, update: { followers }, create: { assetId: asset.id, date: today, followers } });

  // Day by day reach for the last month.
  const [series] = await insights(`${id}/insights`, ["reach"], { period: "day", metric_type: "time_series", since: unix(ago(29)), until: unix(today) });
  for (const point of series?.values ?? []) {
    if (!point.end_time || typeof point.value !== "number") continue;
    // Each figure is stamped with the end of the day it counts.
    const date = new Date(iso(new Date(new Date(point.end_time).getTime() - DAY)));
    await prisma.igDay.upsert({ where: { assetId_date: { assetId: asset.id, date } }, update: { reach: point.value }, create: { assetId: asset.id, date, reach: point.value } });
  }

  // The last 28 full days, and the 28 before them.
  const to = ago(1);
  const totals: IgSaved = {
    from: iso(ago(28)),
    to: iso(to),
    now: (await periodTotals(id, ago(28), to)).totals,
    before: (await periodTotals(id, ago(56), ago(29))).totals,
  };

  const posts: Media[] = [];
  let after: string | undefined;
  for (let page = 0; page < 4; page++) {
    const body = await graph<{ data?: Media[]; paging?: { cursors?: { after?: string }; next?: string } }>(`${id}/media`, { fields: "id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count", limit: 25, after });
    posts.push(...(body.data ?? []));
    after = body.paging?.next ? body.paging.cursors?.after : undefined;
    const oldest = body.data?.at(-1);
    if (!after || (oldest && new Date(oldest.timestamp) < ago(HISTORY))) break;
  }
  const known = new Map((await prisma.igMedia.findMany({ where: { assetId: asset.id }, select: { externalId: true, reach: true } })).map((m) => [m.externalId, m.reach]));
  let asked = 0;
  for (const post of posts) {
    const postedAt = new Date(post.timestamp);
    if (postedAt < ago(HISTORY)) continue;
    const data = {
      type: (post.media_product_type || post.media_type || "FEED").slice(0, 30),
      caption: post.caption?.slice(0, 2200) ?? null,
      permalink: post.permalink?.startsWith("https://") ? post.permalink.slice(0, 500) : null,
      postedAt,
      likes: post.like_count ?? 0,
      comments: post.comments_count ?? 0,
    };
    // Older posts barely move, so their figures are fetched once.
    const wanted = asked < 40 && (postedAt > ago(30) || known.get(post.id) == null);
    const figures: { views?: number; reach?: number; saves?: number; shares?: number; interactions?: number } = {};
    if (wanted) {
      asked++;
      // Code 10 here means too few people saw the post for Meta to give figures.
      for (const row of await insights(`${post.id}/insights`, ["views", "reach", "saved", "shares", "total_interactions"], {}, [10])) {
        const value = insightValue(row);
        const key = ({ views: "views", reach: "reach", saved: "saves", shares: "shares", total_interactions: "interactions" } as const)[row.name as "views"];
        if (key && typeof value === "number") figures[key] = value;
      }
    }
    await prisma.igMedia.upsert({ where: { assetId_externalId: { assetId: asset.id, externalId: post.id } }, update: { ...data, ...figures }, create: { assetId: asset.id, externalId: post.id, ...data, ...figures } });
  }
  return { name: profile.username?.slice(0, 190), followers, totals: JSON.stringify(totals) };
}

/** Fetches one linked account. Returns what went wrong, or null. Does nothing if already running. */
export async function syncAsset(assetId: string): Promise<string | null> {
  const claim = await prisma.metaAsset.updateMany({
    where: { id: assetId, OR: [{ syncStartedAt: null }, { syncStartedAt: { lt: new Date(Date.now() - 10 * 60_000) } }, { syncError: { not: null } }] },
    data: { syncStartedAt: new Date(), syncError: null },
  });
  if (!claim.count) return null;
  const asset = await prisma.metaAsset.findUniqueOrThrow({ where: { id: assetId } });
  try {
    const found = asset.kind === "AD_ACCOUNT" ? await syncAdAccount(asset) : await syncInstagram(asset);
    await prisma.metaAsset.update({ where: { id: assetId }, data: { ...found, name: found.name || asset.name, syncedAt: new Date(), syncStartedAt: null } });
    return null;
  } catch (error) {
    console.error(`Meta sync of ${asset.kind} ${asset.externalId} failed:`, error instanceof Error ? error.message : error);
    const message = error instanceof MetaError ? error.message : "Something went wrong while saving the numbers.";
    // The attempt's time stays, so a broken account isn't retried on every page view.
    await prisma.metaAsset.updateMany({ where: { id: assetId }, data: { syncError: message.slice(0, 500) } });
    return message;
  }
}

export async function syncAssets(ids: string[]) {
  const problems: string[] = [];
  for (const id of ids) {
    const problem = await syncAsset(id);
    if (problem) problems.push(problem);
  }
  return problems;
}

/** Which of these are due for another fetch. */
export function staleIds(assets: { id: string; syncedAt: Date | null; syncStartedAt: Date | null }[]) {
  if (!metaReady()) return [];
  const now = Date.now();
  return assets
    .filter((a) => (!a.syncedAt || now - a.syncedAt.getTime() > STALE_AFTER) && (!a.syncStartedAt || now - a.syncStartedAt.getTime() > 3_600_000))
    .map((a) => a.id);
}

export type Found = { kind: "AD_ACCOUNT" | "INSTAGRAM"; externalId: string; name: string; detail: string; currency?: string };

/** The ad accounts and Instagram accounts the token can see. */
export async function discoverAssets() {
  const found: Found[] = [];
  const problems: string[] = [];
  try {
    for (const a of await graphList<{ account_id: string; name?: string; currency?: string; business_name?: string }>("me/adaccounts", { fields: "account_id,name,currency,business_name", limit: 100 }))
      found.push({ kind: "AD_ACCOUNT", externalId: a.account_id, name: (a.name || a.account_id).slice(0, 190), currency: a.currency, detail: [a.business_name, a.currency].filter(Boolean).join(" · ") });
  } catch (error) {
    problems.push(`Ad accounts: ${error instanceof MetaError ? error.message : "couldn't be listed."}`);
  }
  try {
    for (const p of await graphList<{ name?: string; instagram_business_account?: { id: string; username?: string; followers_count?: number } }>("me/accounts", { fields: "name,instagram_business_account{id,username,followers_count}", limit: 100 })) {
      const ig = p.instagram_business_account;
      if (ig) found.push({ kind: "INSTAGRAM", externalId: ig.id, name: (ig.username || ig.id).slice(0, 190), detail: [p.name, ig.followers_count === undefined ? "" : `${ig.followers_count.toLocaleString("en-IN")} followers`].filter(Boolean).join(" · ") });
    }
  } catch (error) {
    problems.push(`Instagram accounts: ${error instanceof MetaError ? error.message : "couldn't be listed."}`);
  }
  found.sort((a, b) => a.name.localeCompare(b.name));
  return { found, problems };
}
