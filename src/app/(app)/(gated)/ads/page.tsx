import Link from "next/link";
import { CampaignCard } from "@/components/agency/campaign-card";
import { clientScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { campaignStats } from "@/lib/ads";
import { dateOnly } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";

export default async function AdsDeskPage() {
  const session = await requireModule("ads");
  const campaigns = await prisma.adCampaign.findMany({
    where: { status: { in: ["LIVE", "PAUSED"] }, client: clientScope(session) },
    include: { results: true, client: { select: { id: true, name: true } } },
    orderBy: { endDate: "asc" },
  });
  const today = dateOnly();
  const stats = campaigns.map((c) => ({ c, s: campaignStats(c, today) }));
  // Campaigns that need a look come first.
  stats.sort((a, b) => Number(Boolean(b.s.pace && b.s.pace !== "On pace")) - Number(Boolean(a.s.pace && a.s.pace !== "On pace")));
  const budget = campaigns.reduce((t, c) => t + c.budget, 0);
  const spend = stats.reduce((t, x) => t + x.s.spend, 0);
  const attention = stats.filter((x) => x.s.pace && x.s.pace !== "On pace").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Ads desk</h1>
        <p className="text-sm text-neutral-500">
          {campaigns.length} running or paused · {rupees(spend)} of {rupees(budget)} spent{attention > 0 && ` · ${attention} need attention`}
        </p>
      </div>
      {campaigns.length === 0 && <p className="text-sm text-neutral-500">Add campaigns on a client&apos;s Ads tab.</p>}
      <div className="space-y-4">
        {stats.map(({ c }) => (
          <CampaignCard key={c.id} campaign={c} title={<Link href={`/clients/${c.client.id}/ads`} className="hover:underline">{c.client.name} · {c.name}</Link>} />
        ))}
      </div>
    </div>
  );
}
