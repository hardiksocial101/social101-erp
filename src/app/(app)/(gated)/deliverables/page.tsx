import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ProgressList } from "@/components/agency/progress-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { myClientIds } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { isMonthKey, monthKey, monthRange, shiftMonth } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { deliverableProgress } from "@/lib/deliverables";

export default async function DeliverablesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const session = await requireModule("deliverables");
  const current = monthKey(dateOnly());
  const asked = (await searchParams).month;
  const month = isMonthKey(asked) ? asked : current;
  const mine = await myClientIds(session);
  const rows = (await deliverableProgress(month)).filter((r) => !mine || mine.has(r.clientId));
  const clients = [...new Map(rows.map((r) => [r.clientId, r.clientName]))];
  const label = monthRange(month).start.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const arrow = "grid size-9 place-items-center rounded-full border border-input bg-card hover:bg-accent";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Deliverables</h1>
          <p className="text-sm text-neutral-500">What each client was promised and what&apos;s done. Visible to the whole team.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/deliverables?month=${shiftMonth(month, -1)}`} aria-label="Previous month" className={arrow}><ChevronLeft className="size-4" /></Link>
          <span className="min-w-36 text-center font-semibold">{label}</span>
          <Link href={`/deliverables?month=${shiftMonth(month, 1)}`} aria-label="Next month" className={arrow}><ChevronRight className="size-4" /></Link>
        </div>
      </div>
      {clients.length === 0 && <p className="text-sm text-neutral-500">Add monthly deliverables on a client&apos;s Deliverables tab.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {clients.map(([id, name]) => {
          const mine = rows.filter((r) => r.clientId === id);
          const done = mine.reduce((s, r) => s + Math.min(r.done, r.monthly), 0);
          const total = mine.reduce((s, r) => s + r.monthly, 0);
          return (
            <Card key={id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle><Link href={`/clients/${id}`} className="hover:underline">{name}</Link></CardTitle>
                <span className="text-sm font-semibold text-primary">{Math.round((done / total) * 100)}%</span>
              </CardHeader>
              {/* Manual counts can only be changed for the current month. */}
              <CardContent><ProgressList rows={mine} canRecord={false} /></CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
