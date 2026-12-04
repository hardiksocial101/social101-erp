import Link from "next/link";
import { formatDate } from "@/lib/date";
import { RANGES, type Period, type RangeKey } from "@/lib/meta/stats";
import { cn } from "@/lib/utils";

export function RangeTabs({ path, period }: { path: string; period: Period & { key: RangeKey } }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav className="flex flex-wrap gap-2" aria-label="Period">
        {RANGES.map(([key, label]) => (
          <Link key={key} href={`${path}?range=${key}`} aria-current={period.key === key ? "page" : undefined} className={cn("rounded-full border px-3.5 py-1.5 text-xs font-medium", period.key === key ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent")}>
            {label}
          </Link>
        ))}
      </nav>
      <p className="text-xs text-neutral-500">{formatDate(period.from)} to {formatDate(period.to)}</p>
    </div>
  );
}

export function Freshness({ assets }: { assets: { name: string; syncedAt: Date | null; syncError: string | null; syncStartedAt: Date | null }[] }) {
  const failed = assets.filter((a) => a.syncError);
  const running = assets.some((a) => a.syncStartedAt && !a.syncError);
  // The stalest of the accounts that are working; broken ones are listed with their reason.
  const times = assets.filter((a) => !a.syncError && a.syncedAt).map((a) => a.syncedAt!.getTime());
  const oldest = times.length ? new Date(Math.min(...times)) : null;
  return (
    <div className="space-y-1 text-xs text-neutral-500">
      <p>{running ? "Fetching fresh numbers; reload in a minute or two." : oldest ? `Fetched from Meta ${oldest.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}.` : "Not fetched yet."}</p>
      {failed.map((a) => <p key={a.name} role="alert" className="text-destructive">{a.name}: {a.syncError}</p>)}
    </div>
  );
}
