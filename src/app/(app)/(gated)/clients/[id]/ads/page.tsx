import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { addAdResult, addCampaign, setCampaignStatus } from "@/app/actions/growth";
import { refreshClientMeta } from "@/app/actions/meta";
import { AdTiles, CampaignTable, SpendChart } from "@/components/meta/ad-views";
import { MetaReportForm, RefreshButton } from "@/components/meta/forms";
import { Freshness, RangeTabs } from "@/components/meta/range-tabs";
import { aiConfigured } from "@/lib/ai";
import { canOpen } from "@/lib/access";
import { metaReady } from "@/lib/meta/graph";
import { adGroups, reportDates, resolveRange } from "@/lib/meta/stats";
import { staleIds, syncAssets } from "@/lib/meta/sync";
import { ActionForm } from "@/components/agency/action-form";
import { CampaignCard } from "@/components/agency/campaign-card";
import { ClientHeader } from "@/components/agency/client-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export default async function ClientAdsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ range?: string }> }) {
  await requireModule("clients", "ads");
  const { id } = await params;
  const session = await verifySession();
  const a = await clientAccess(session, id);
  if (!a) notFound();
  const campaigns = await prisma.adCampaign.findMany({ where: { clientId: id }, include: { results: true }, orderBy: { startDate: "desc" } });
  const assets = await prisma.metaAsset.findMany({ where: { clientId: id, kind: "AD_ACCOUNT" }, orderBy: { name: "asc" } });
  const due = staleIds(assets);
  if (due.length) after(async () => void (await syncAssets(due)));
  const period = resolveRange((await searchParams).range);
  const groups = await adGroups(assets, period);
  const reports = a.canWork && assets.length > 0 && (await canOpen(session.role, "client-reports"));
  const today = dateOnly().toISOString().slice(0, 10);
  const open = campaigns.filter((c) => c.status !== "ENDED");

  return (
    <div className="space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/ads" />
      {assets.length === 0 ? (
        <p className="rounded-2xl border bg-card p-4 text-sm">No Meta ad account is linked to this client yet. An admin links it under Ads desk → Meta accounts.</p>
      ) : (
        <div className="space-y-4">
          <RangeTabs path={`/clients/${id}/ads`} period={period} />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Freshness assets={assets} />
            {a.canWork && metaReady() && <RefreshButton action={refreshClientMeta.bind(null, id)} />}
          </div>
          {groups.map((g) => (
            <section key={g.currency} className="space-y-4">
              {groups.length > 1 && <h2 className="text-lg font-semibold">Accounts in {g.currency}</h2>}
              <AdTiles totals={g.totals} before={g.before} currency={g.currency} />
              <div className="rounded-2xl border bg-card p-4"><SpendChart currency={g.currency} daily={g.daily.map((d) => ({ date: d.date, spend: d.totals.spend }))} /></div>
              <CampaignTable currency={g.currency} rows={g.campaigns.filter((c) => c.totals.spend > 0 || c.status === "ACTIVE").map((c) => ({ key: `${c.assetId}${c.campaignId}`, name: c.name, status: c.status, totals: c.totals }))} />
            </section>
          ))}
          {reports && (
            <Card>
              <CardHeader><CardTitle>Ads report for the client</CardTitle></CardHeader>
              <CardContent><MetaReportForm clientId={id} area="ADS" {...reportDates()} ai={aiConfigured()} /></CardContent>
            </Card>
          )}
        </div>
      )}
      <div className="border-t pt-6">
        <h2 className="text-lg font-semibold">Tracked by hand</h2>
        <p className="text-sm text-neutral-500">
          Budgets you plan yourself, and platforms other than Meta. Ad creatives are requested under{" "}
          <Link href={`/requests/new?client=${id}`} className="font-semibold text-primary hover:underline">Requests</Link>.
        </p>
      </div>
      {campaigns.length === 0 && <p className="text-sm text-neutral-500">No campaigns yet.</p>}
      <div className="space-y-4">
        {campaigns.map((c) => (
          <CampaignCard key={c.id} campaign={c}>
            {a.canWork && (
              <div className="flex gap-2">
                {(["LIVE", "PAUSED", "ENDED"] as const).filter((s) => s !== c.status).map((s) => (
                  <form key={s} action={setCampaignStatus.bind(null, id, c.id, s)}>
                    <Button type="submit" size="xs" variant="outline">{s === "LIVE" ? "Set live" : s === "PAUSED" ? "Pause" : "End"}</Button>
                  </form>
                ))}
              </div>
            )}
          </CampaignCard>
        ))}
      </div>
      {a.canWork && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>New campaign</CardTitle></CardHeader>
            <CardContent>
              <ActionForm action={addCampaign.bind(null, id)} submit="Add campaign" resetKey={campaigns.length} fields={[{ name: "name", label: "Campaign name", required: true, wide: true }, { name: "platform", label: "Platform", type: "select", options: [["META", "Meta"], ["GOOGLE", "Google"], ["OTHER", "Other"]] }, { name: "budget", label: "Total budget (₹)", type: "number", required: true }, { name: "startDate", label: "Starts", type: "date", required: true }, { name: "endDate", label: "Ends", type: "date", required: true }, { name: "objective", label: "Objective", wide: true }]} />
            </CardContent>
          </Card>
          {open.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Record a day&apos;s results</CardTitle></CardHeader>
              <CardContent>
                <ActionForm action={addAdResult.bind(null, id)} submit="Save results" fields={[{ name: "campaignId", label: "Campaign", type: "select", options: open.map((c) => [c.id, c.name]), wide: true }, { name: "date", label: "Date", type: "date", required: true, defaultValue: today }, { name: "spend", label: "Spend (₹)", type: "number", required: true }, { name: "impressions", label: "Impressions", type: "number", defaultValue: 0 }, { name: "clicks", label: "Clicks", type: "number", defaultValue: 0 }, { name: "leads", label: "Leads", type: "number", defaultValue: 0 }]} />
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
