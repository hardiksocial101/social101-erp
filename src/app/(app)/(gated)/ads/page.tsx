import Link from "next/link";
import { after } from "next/server";
import { refreshAllMeta } from "@/app/actions/meta";
import { CampaignCard } from "@/components/agency/campaign-card";
import { AdTiles, CampaignTable, SpendChart } from "@/components/meta/ad-views";
import { RefreshButton } from "@/components/meta/forms";
import { Freshness, RangeTabs } from "@/components/meta/range-tabs";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/access";
import { campaignStats } from "@/lib/ads";
import { clientScope } from "@/lib/client-scope";
import { dateOnly } from "@/lib/date";
import { metaReady } from "@/lib/meta/graph";
import { addAds, noAds, type AdTotals } from "@/lib/meta/numbers";
import { adGroups, resolveRange } from "@/lib/meta/stats";
import { staleIds, syncAssets } from "@/lib/meta/sync";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";

const WANTS_RESULTS = /LEAD|SALES|CONVERSION|MESSAGE/;

export default async function AdsDeskPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const session = await requireModule("ads");
  const period = resolveRange((await searchParams).range);
  const [assets, campaigns] = await Promise.all([
    prisma.metaAsset.findMany({ where: { kind: "AD_ACCOUNT", client: clientScope(session) }, include: { client: { select: { id: true, name: true } } }, orderBy: { name: "asc" } }),
    prisma.adCampaign.findMany({ where: { status: { in: ["LIVE", "PAUSED"] }, client: clientScope(session) }, include: { results: true, client: { select: { id: true, name: true } } }, orderBy: { endDate: "asc" } }),
  ]);
  const due = staleIds(assets);
  if (due.length) after(async () => void (await syncAssets(due)));
  const groups = await adGroups(assets, period);
  const byAsset = new Map(assets.map((a) => [a.id, a]));

  const today = dateOnly();
  const manual = campaigns.map((c) => ({ c, s: campaignStats(c, today) })).sort((a, b) => Number(Boolean(b.s.pace && b.s.pace !== "On pace")) - Number(Boolean(a.s.pace && a.s.pace !== "On pace")));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Ads desk</h1>
          <p className="text-sm text-neutral-500">Meta ads for your clients, with campaigns you track by hand below.</p>
        </div>
        {session.role === "ADMIN" && <Button variant="outline" nativeButton={false} render={<Link href="/ads/connect">Meta accounts</Link>} />}
      </div>

      {assets.length === 0 ? (
        <p className="rounded-2xl border bg-card p-4 text-sm">
          No Meta ad accounts are linked to your clients yet.{" "}
          {session.role === "ADMIN" ? <Link href="/ads/connect" className="font-semibold text-primary hover:underline">Connect Meta</Link> : "An admin links them."}
        </p>
      ) : (
        <>
          <RangeTabs path="/ads" period={period} />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Freshness assets={assets} />
            {metaReady() && <RefreshButton action={refreshAllMeta} />}
          </div>
          {groups.map((g) => {
            const clients = new Map<string, { id: string; name: string; totals: AdTotals }>();
            for (const [assetId, n] of g.byAsset) {
              const client = byAsset.get(assetId)!.client;
              const line = clients.get(client.id) ?? { ...client, totals: noAds() };
              addAds(line.totals, n.totals);
              clients.set(client.id, line);
            }
            const name = (c: (typeof g.campaigns)[number]) => {
              const client = byAsset.get(c.assetId)!.client;
              return <><Link href={`/clients/${client.id}/ads?range=${period.key}`} className="font-medium hover:underline">{client.name}</Link> · {c.name}</>;
            };
            const quiet = g.campaigns.filter((c) => c.status === "ACTIVE" && WANTS_RESULTS.test(c.objective ?? "") && c.totals.spend > 0 && !c.totals.leads && !c.totals.conversations && !c.totals.purchases);
            return (
              <section key={g.currency} className="space-y-4">
                {groups.length > 1 && <h2 className="text-lg font-semibold">Accounts in {g.currency}</h2>}
                <AdTiles totals={g.totals} before={g.before} currency={g.currency} />
                <div className="rounded-2xl border bg-card p-4"><SpendChart currency={g.currency} daily={g.daily.map((d) => ({ date: d.date, spend: d.totals.spend }))} /></div>
                {quiet.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-destructive">Running, spending, and no results in this period ({quiet.length})</h3>
                    <CampaignTable currency={g.currency} rows={quiet.map((c) => ({ key: `${c.assetId}${c.campaignId}`, name: name(c), totals: c.totals }))} />
                  </div>
                )}
                <h3 className="text-sm font-semibold">By client</h3>
                <CampaignTable first="Client" currency={g.currency} rows={[...clients.values()].sort((a, b) => b.totals.spend - a.totals.spend).map((c) => ({ key: c.id, name: <Link href={`/clients/${c.id}/ads?range=${period.key}`} className="font-medium hover:underline">{c.name}</Link>, totals: c.totals }))} />
                <h3 className="text-sm font-semibold">Biggest campaigns</h3>
                <CampaignTable currency={g.currency} rows={g.campaigns.filter((c) => c.totals.spend > 0).slice(0, 15).map((c) => ({ key: `${c.assetId}${c.campaignId}`, name: name(c), status: c.status, totals: c.totals }))} />
              </section>
            );
          })}
        </>
      )}

      <div className="space-y-4 border-t pt-6">
        <div>
          <h2 className="text-lg font-semibold">Tracked by hand</h2>
          <p className="text-sm text-neutral-500">
            {manual.length} running or paused · {rupees(manual.reduce((t, x) => t + x.s.spend, 0))} of {rupees(campaigns.reduce((t, c) => t + c.budget, 0))} spent. Add them on a client&apos;s Ads tab.
          </p>
        </div>
        {manual.map(({ c }) => (
          <CampaignCard key={c.id} campaign={c} title={<Link href={`/clients/${c.client.id}/ads`} className="hover:underline">{c.client.name} · {c.name}</Link>} />
        ))}
      </div>
    </div>
  );
}
