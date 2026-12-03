import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/agency/ui";
import { campaignStats } from "@/lib/ads";
import { dateOnly, formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { humanize } from "@/lib/utils";

type Props = {
  campaign: Parameters<typeof campaignStats>[0] & { name: string; platform: string };
  title?: React.ReactNode;
  children?: React.ReactNode;
};

export function CampaignCard({ campaign: c, title, children }: Props) {
  const s = campaignStats(c, dateOnly());
  const money = (v: number | null) => (v === null ? "—" : `₹${v.toFixed(v < 100 ? 2 : 0)}`);
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{title ?? c.name}</p>
          <p className="text-xs text-neutral-500">{humanize(c.platform)} · {formatDate(c.startDate)} to {formatDate(c.endDate)}</p>
        </div>
        <div className="flex gap-2">
          {s.pace && <Badge variant={s.pace === "On pace" ? "secondary" : "destructive"}>{s.pace}</Badge>}
          <Badge>{humanize(c.status)}</Badge>
        </div>
      </div>
      <div>
        <p className="mb-1 flex justify-between tabular-nums"><span>{rupees(s.spend)} spent</span><span className="text-neutral-500">of {rupees(c.budget)}</span></p>
        <ProgressBar done={s.spend} total={c.budget || 1} />
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
        {[["Impressions", s.impressions.toLocaleString("en-IN")], ["Clicks", s.clicks.toLocaleString("en-IN")], ["CTR", s.ctr === null ? "—" : `${s.ctr.toFixed(2)}%`], ["Cost per click", money(s.cpc)], ["Leads", s.leads.toLocaleString("en-IN")], ["Cost per lead", money(s.cpl)]].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-muted p-2">
            <dt className="text-[0.65rem] text-neutral-500">{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {children}
    </div>
  );
}
