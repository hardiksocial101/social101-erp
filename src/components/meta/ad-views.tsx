import { BarChart } from "@/components/meta/bar-chart";
import { StatTile } from "@/components/meta/stat-tile";
import { formatDate } from "@/lib/date";
import { count, money, percent, rates, type AdTotals } from "@/lib/meta/numbers";
import { humanize } from "@/lib/utils";

export const dayLabel = (date: string) => formatDate(new Date(date)).replace(/ \d{4}$/, "");

export function AdTiles({ totals: t, before: b, currency, reach }: { totals: AdTotals; before: AdTotals; currency: string; reach?: number | null }) {
  const r = rates(t);
  const p = rates(b);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile label="Spent" value={money(t.spend, currency)} now={t.spend} before={b.spend} />
      {(t.leads > 0 || b.leads > 0) && (
        <>
          <StatTile label="Leads" value={count(t.leads)} now={t.leads} before={b.leads} better="up" />
          <StatTile label="Cost per lead" value={money(r.costPerLead, currency, true)} now={r.costPerLead} before={p.costPerLead} better="down" />
        </>
      )}
      {(t.conversations > 0 || b.conversations > 0) && (
        <>
          <StatTile label="Chats started" value={count(t.conversations)} now={t.conversations} before={b.conversations} better="up" />
          <StatTile label="Cost per chat" value={money(r.costPerConversation, currency, true)} now={r.costPerConversation} before={p.costPerConversation} better="down" />
        </>
      )}
      {(t.purchases > 0 || b.purchases > 0) && (
        <>
          <StatTile label="Purchases" value={count(t.purchases)} now={t.purchases} before={b.purchases} better="up" />
          <StatTile label="Return on ad spend" value={r.roas === null || !t.purchaseValue ? "—" : `${r.roas.toFixed(2)}×`} now={r.roas} before={p.roas} better="up" note={money(t.purchaseValue, currency)} />
        </>
      )}
      <StatTile label="Impressions" value={count(t.impressions)} now={t.impressions} before={b.impressions} better="up" note={reach ? `${count(reach)} people` : undefined} />
      <StatTile label="Link clicks" value={count(t.linkClicks)} now={t.linkClicks} before={b.linkClicks} better="up" />
      <StatTile label="Click-through rate" value={percent(r.ctr)} now={r.ctr} before={p.ctr} better="up" />
      <StatTile label="Cost per 1,000 views" value={money(r.cpm, currency, true)} now={r.cpm} before={p.cpm} better="down" />
    </div>
  );
}

export function SpendChart({ daily, currency }: { daily: { date: string; spend: number }[]; currency: string }) {
  return <BarChart title={`Spend by day (${currency})`} points={daily.map((d) => ({ key: d.date, label: dayLabel(d.date), value: d.spend, text: money(d.spend, currency) }))} />;
}

export type CampaignRow = { key: string; name: React.ReactNode; status?: string | null; totals: AdTotals };

export function CampaignTable({ rows, currency, first = "Campaign" }: { rows: CampaignRow[]; currency: string; first?: string }) {
  if (!rows.length) return <p className="text-sm text-neutral-500">No campaigns spent anything in this period.</p>;
  const any = (key: "leads" | "conversations" | "purchases") => rows.some((r) => r.totals[key] > 0);
  const [leads, chats, purchases] = [any("leads"), any("conversations"), any("purchases")];
  const head = "px-3 py-2 text-right font-medium whitespace-nowrap";
  const cell = "px-3 py-2 text-right tabular-nums whitespace-nowrap";
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b text-xs text-neutral-500">
          <tr>
            <th className="px-3 py-2 text-left font-medium">{first}</th>
            <th className={head}>Spent</th>
            {leads && <><th className={head}>Leads</th><th className={head}>Per lead</th></>}
            {chats && <><th className={head}>Chats</th><th className={head}>Per chat</th></>}
            {purchases && <><th className={head}>Purchases</th><th className={head}>Return</th></>}
            <th className={head}>Link clicks</th>
            <th className={head}>CTR</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, name, status, totals: t }) => {
            const r = rates(t);
            return (
              <tr key={key} className="border-b last:border-0">
                <td className="max-w-72 min-w-48 px-3 py-2 break-words">
                  {name}
                  {status && <span className="block text-xs text-neutral-500">{humanize(status)}</span>}
                </td>
                <td className={cell}>{money(t.spend, currency)}</td>
                {leads && <><td className={cell}>{count(t.leads)}</td><td className={cell}>{money(r.costPerLead, currency, true)}</td></>}
                {chats && <><td className={cell}>{count(t.conversations)}</td><td className={cell}>{money(r.costPerConversation, currency, true)}</td></>}
                {purchases && <><td className={cell}>{count(t.purchases)}</td><td className={cell}>{r.roas === null || !t.purchaseValue ? "—" : `${r.roas.toFixed(2)}×`}</td></>}
                <td className={cell}>{count(t.linkClicks)}</td>
                <td className={cell}>{percent(r.ctr)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
