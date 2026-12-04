import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OPEN_STAGES } from "@/lib/crm-shared";
import { formatDateTime } from "@/lib/date";
import { prisma } from "@/lib/prisma";

/** Leads waiting on this person: new ones to call, and follow-ups that have come due. */
export async function LeadsCard({ employeeId }: { employeeId: string }) {
  const now = new Date();
  const leads = await prisma.lead.findMany({
    where: { ownerId: employeeId, duplicateOfId: null, OR: [{ stage: "NEW" }, { stage: { in: OPEN_STAGES }, nextFollowUpAt: { lte: new Date(now.getTime() + 86_400_000) } }] },
    orderBy: [{ nextFollowUpAt: "asc" }, { createdAt: "desc" }],
    take: 6,
  });
  if (!leads.length) return null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Leads waiting on you</CardTitle>
        <Link href="/crm" className="text-xs font-semibold text-primary hover:underline">All leads</Link>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {leads.map((l) => (
            <li key={l.id} className="flex flex-wrap justify-between gap-2">
              <Link href={`/crm/${l.id}`} className="font-medium hover:underline">{l.name}{l.company && ` · ${l.company}`}</Link>
              <span className={l.nextFollowUpAt && l.nextFollowUpAt <= now ? "font-semibold text-destructive" : "text-neutral-500"}>{l.nextFollowUpAt ? `Follow up ${formatDateTime(l.nextFollowUpAt)}` : "New, not yet contacted"}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
