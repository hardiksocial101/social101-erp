import { AdTiles, CampaignTable, SpendChart } from "@/components/meta/ad-views";
import { IgTiles, PostTable, ReachChart } from "@/components/meta/instagram-views";
import { formatDate } from "@/lib/date";
import { count } from "@/lib/meta/numbers";
import type { Snapshot } from "@/lib/meta/report-types";

/** The saved figures of a report. Used by the team, the review link and the client portal. */
export function ReportFigures({ snapshot }: { snapshot: Snapshot }) {
  return (
    <div className="space-y-6">
      <p className="text-xs text-neutral-500">Figures from Meta for {formatDate(new Date(snapshot.from))} to {formatDate(new Date(snapshot.to))}, compared with the period before.</p>
      {snapshot.kind === "ADS"
        ? snapshot.accounts.map((a) => (
            <section key={a.name} className="space-y-4">
              <h3 className="font-semibold">{a.name}</h3>
              <AdTiles totals={a.totals} before={a.before} currency={a.currency} reach={a.reach} />
              <SpendChart daily={a.daily} currency={a.currency} />
              <CampaignTable currency={a.currency} rows={a.campaigns.map((c, i) => ({ key: `${i}`, name: c.name, totals: c.totals }))} />
            </section>
          ))
        : snapshot.accounts.map((a) => (
            <section key={a.username} className="space-y-4">
              <h3 className="font-semibold">@{a.username}</h3>
              <IgTiles followers={a.followers} followerNote={a.followerChange === null ? undefined : `${a.followerChange >= 0 ? "+" : ""}${count(a.followerChange)} in the period`} totals={a.totals} before={a.before} uniqueDays={a.uniqueDays} days={a.days} />
              {a.reach.length > 0 && <ReachChart reach={a.reach} />}
              <h4 className="text-sm font-semibold">Top posts</h4>
              <PostTable posts={a.posts.map((p) => ({ ...p, postedAt: new Date(p.postedAt) }))} />
            </section>
          ))}
    </div>
  );
}
