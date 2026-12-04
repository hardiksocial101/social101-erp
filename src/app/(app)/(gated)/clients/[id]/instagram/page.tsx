import { notFound } from "next/navigation";
import { after } from "next/server";
import { refreshClientMeta } from "@/app/actions/meta";
import { ClientHeader } from "@/components/agency/client-header";
import { MetaReportForm, RefreshButton } from "@/components/meta/forms";
import { IgTiles, PostTable, ReachChart } from "@/components/meta/instagram-views";
import { Freshness } from "@/components/meta/range-tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { canOpen, requireModule } from "@/lib/access";
import { aiConfigured } from "@/lib/ai";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { metaReady } from "@/lib/meta/graph";
import { count, type IgSaved } from "@/lib/meta/numbers";
import { reportDates } from "@/lib/meta/stats";
import { staleIds, syncAssets } from "@/lib/meta/sync";
import { prisma } from "@/lib/prisma";

const DAY = 86_400_000;

export default async function ClientInstagramPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("content", "ads");
  const { id } = await params;
  const session = await verifySession();
  const a = await clientAccess(session, id);
  if (!a) notFound();
  const today = dateOnly();
  const assets = await prisma.metaAsset.findMany({
    where: { clientId: id, kind: "INSTAGRAM" },
    include: {
      igDays: { where: { date: { gte: new Date(today.getTime() - 30 * DAY) } }, orderBy: { date: "asc" } },
      media: { where: { postedAt: { gte: new Date(today.getTime() - 90 * DAY) } } },
    },
    orderBy: { name: "asc" },
  });
  const due = staleIds(assets);
  if (due.length) after(async () => void (await syncAssets(due)));
  const reports = a.canWork && assets.length > 0 && (await canOpen(session.role, "client-reports"));

  return (
    <div className="space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/instagram" />
      {assets.length === 0 ? (
        <p className="rounded-2xl border bg-card p-4 text-sm">No Instagram account is linked to this client yet. An admin links it under Ads desk → Meta accounts.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Freshness assets={assets} />
            {a.canWork && metaReady() && <RefreshButton action={refreshClientMeta.bind(null, id)} />}
          </div>
          {assets.map((asset) => {
            const saved = asset.totals ? (JSON.parse(asset.totals) as IgSaved) : null;
            const noted = asset.igDays.filter((d) => d.followers !== null);
            const gained = noted.length > 1 ? noted.at(-1)!.followers! - noted[0].followers! : null;
            const reach = asset.igDays.filter((d) => d.reach !== null).map((d) => ({ date: d.date.toISOString().slice(0, 10), value: d.reach! }));
            const posts = [...asset.media].sort((x, y) => (y.views ?? y.reach ?? y.likes) - (x.views ?? x.reach ?? x.likes)).slice(0, 15);
            return (
              <section key={asset.id} className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold break-words">@{asset.name}</h2>
                  {saved && <p className="text-xs text-neutral-500">Last 28 days, {formatDate(new Date(saved.from))} to {formatDate(new Date(saved.to))}, against the 28 before. Meta can take two days to settle a figure.</p>}
                </div>
                <IgTiles
                  followers={asset.followers}
                  followerNote={gained === null ? "change shows after a few days" : `${gained >= 0 ? "+" : ""}${count(gained)} since ${formatDate(noted[0].date)}`}
                  totals={saved?.now ?? {}}
                  before={saved?.before ?? {}}
                />
                <div className="rounded-2xl border bg-card p-4"><ReachChart reach={reach} /></div>
                <h3 className="text-sm font-semibold">Top posts, last 90 days</h3>
                <PostTable posts={posts} />
              </section>
            );
          })}
          {reports && (
            <Card>
              <CardHeader><CardTitle>Instagram report for the client</CardTitle></CardHeader>
              <CardContent><MetaReportForm clientId={id} area="SOCIAL" {...reportDates()} ai={aiConfigured()} /></CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
