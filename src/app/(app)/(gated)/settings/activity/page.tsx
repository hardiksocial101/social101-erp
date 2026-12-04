import Link from "next/link";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { activityWhere, type ActivityFilter } from "@/lib/activity";
import { ACTION_GROUPS, ACTIONS, type Action } from "@/lib/audit-actions";
import { requireRole } from "@/lib/dal";
import { formatDateTime } from "@/lib/date";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

const PAGE = 100;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<ActivityFilter & { page?: string }> }) {
  await requireRole(["ADMIN"]);
  const s = await searchParams;
  const page = Math.max(Math.floor(Number(s.page)) || 1, 1);
  const where = activityWhere(s);
  const [rows, total, people] = await Promise.all([
    prisma.activityLog.findMany({ where, orderBy: { at: "desc" }, skip: (page - 1) * PAGE, take: PAGE }),
    prisma.activityLog.count({ where }),
    peopleOptions(),
  ]);
  const query = (extra: Record<string, string>) => new URLSearchParams(Object.entries({ group: s.group ?? "", who: s.who ?? "", from: s.from ?? "", to: s.to ?? "", ...extra }).filter(([, v]) => v)).toString();

  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <Link href="/settings" className="eyebrow hover:underline">Settings</Link>
        <h1 className="page-title mt-1">Activity log</h1>
        <p className="text-sm text-neutral-500">Sign-ins, access changes, money, and who opened or downloaded sensitive records. Entries can&apos;t be edited or removed here.</p>
      </div>
      <form key={query({})} className="flex flex-wrap items-end gap-2">
        <select name="group" defaultValue={s.group ?? ""} aria-label="Kind" className={cn(selectClass, "w-52")}><option value="">Everything</option>{ACTION_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}</select>
        <select name="who" defaultValue={s.who ?? ""} aria-label="Person" className={cn(selectClass, "w-56")}><option value="">Anyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        <label className="text-xs text-neutral-500">From<Input type="date" name="from" defaultValue={s.from ?? ""} className="w-40" /></label>
        <label className="text-xs text-neutral-500">To<Input type="date" name="to" defaultValue={s.to ?? ""} className="w-40" /></label>
        <Button type="submit" variant="outline">Filter</Button>
        <Button variant="ghost" nativeButton={false} render={<a href={`/api/activity?${query({})}`}>Download</a>} />
      </form>
      <Card>
        <CardContent>
          {rows.length === 0 ? <p className="text-sm text-neutral-500">Nothing recorded for this filter.</p> : (
            <ul className="divide-y text-sm">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2">
                  <span className="min-w-0 flex-1 basis-60 break-words"><strong>{r.actorName}</strong> · {r.summary}</span>
                  <span className="text-xs text-neutral-500">{ACTIONS[r.action as Action]?.[1] ?? r.action} · {formatDateTime(r.at)}{r.ip && r.ip !== "unknown" ? ` · ${r.ip}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <div className="flex items-center gap-3 text-sm">
        <span className="text-neutral-500">{total} entries</span>
        {page > 1 && <Link href={`/settings/activity?${query({ page: String(page - 1) })}`} className="font-semibold text-primary hover:underline">Newer</Link>}
        {page * PAGE < total && <Link href={`/settings/activity?${query({ page: String(page + 1) })}`} className="font-semibold text-primary hover:underline">Older</Link>}
      </div>
    </div>
  );
}
