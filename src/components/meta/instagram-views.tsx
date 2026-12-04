import { BarChart } from "@/components/meta/bar-chart";
import { dayLabel } from "@/components/meta/ad-views";
import { StatTile } from "@/components/meta/stat-tile";
import { formatDate } from "@/lib/date";
import { count, IG_METRICS, type IgTotals } from "@/lib/meta/numbers";
import { humanize } from "@/lib/utils";

export function IgTiles({ followers, followerNote, totals, before, uniqueDays, days }: { followers: number | null; followerNote?: string; totals: IgTotals; before: IgTotals; uniqueDays?: number; days?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile label="Followers" value={count(followers)} note={followerNote} />
      {IG_METRICS.filter(([key]) => totals[key] !== undefined).map(([key, label]) => {
        const partial = (key === "reach" || key === "accounts_engaged") && uniqueDays !== undefined && days !== undefined && uniqueDays < days;
        return <StatTile key={key} label={label} value={count(totals[key])} now={totals[key]} before={partial ? null : before[key]} better="up" note={partial ? `last ${uniqueDays} days` : undefined} />;
      })}
    </div>
  );
}

export function ReachChart({ reach }: { reach: { date: string; value: number }[] }) {
  return <BarChart title="Accounts reached by day" points={reach.map((r) => ({ key: r.date, label: dayLabel(r.date), value: r.value, text: count(r.value) }))} />;
}

export type PostRow = { type: string; caption: string | null; permalink: string | null; postedAt: Date; views: number | null; reach: number | null; likes: number; comments: number; saves: number | null; shares: number | null };

export function PostTable({ posts }: { posts: PostRow[] }) {
  if (!posts.length) return <p className="text-sm text-neutral-500">No posts in this period.</p>;
  const head = "px-3 py-2 text-right font-medium whitespace-nowrap";
  const cell = "px-3 py-2 text-right tabular-nums whitespace-nowrap";
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b text-xs text-neutral-500">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Post</th>
            {["Views", "Reach", "Likes", "Comments", "Saves", "Shares"].map((h) => <th key={h} className={head}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {posts.map((p, i) => (
            <tr key={p.permalink ?? i} className="border-b last:border-0">
              <td className="max-w-80 min-w-56 px-3 py-2">
                <span className="line-clamp-2 break-words">{p.caption || "No caption"}</span>
                <span className="block text-xs text-neutral-500">
                  {p.type === "REELS" ? "Reel" : p.type === "FEED" ? "Post" : humanize(p.type)} · {formatDate(p.postedAt)}
                  {p.permalink && <> · <a href={p.permalink} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">Open on Instagram</a></>}
                </span>
              </td>
              {[p.views, p.reach, p.likes, p.comments, p.saves, p.shares].map((v, n) => <td key={n} className={cell}>{count(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
