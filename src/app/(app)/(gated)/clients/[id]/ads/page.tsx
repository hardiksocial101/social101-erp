import Link from "next/link";
import { notFound } from "next/navigation";
import { addAdResult, addCampaign, setCampaignStatus } from "@/app/actions/growth";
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

export default async function ClientAdsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients", "ads");
  const { id } = await params;
  const a = await clientAccess(await verifySession(), id);
  if (!a) notFound();
  const campaigns = await prisma.adCampaign.findMany({ where: { clientId: id }, include: { results: true }, orderBy: { startDate: "desc" } });
  const today = dateOnly().toISOString().slice(0, 10);
  const open = campaigns.filter((c) => c.status !== "ENDED");

  return (
    <div className="space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/ads" />
      <p className="text-sm text-neutral-500">
        Ad creatives are requested under{" "}
        <Link href={`/requests/new?client=${id}`} className="font-semibold text-primary hover:underline">Requests</Link>. Spend and results are entered by hand for now.
      </p>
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
