import Link from "next/link";
import { StatusChip } from "@/components/content/status-chip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { clientScope } from "@/lib/client-scope";
import { isReviewOverdue } from "@/lib/content";
import { dateOnly, formatDate } from "@/lib/date";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";

/** Posts waiting on this person: sign-offs they owe, changes they must make, and clients running late. */
export async function ContentQueue({ session }: { session: SessionPayload }) {
  const me = session.employeeId;
  const mine = { OR: [{ assigneeId: me }, { createdById: me }] };
  // Managers sign off everything; account managers sign off their own clients.
  const signOff = { client: canManageClients(session.role) ? clientScope(session) : { OR: [{ accountManagerId: me }, { teamLeaderId: me }] } };

  const posts = await prisma.socialPost.findMany({
    where: {
      OR: [
        { status: "INTERNAL_REVIEW", ...signOff },
        { status: "CHANGES_REQUESTED", ...mine },
        { status: "REJECTED", scheduledFor: { gte: dateOnly() }, ...mine },
        { status: "CLIENT_REVIEW", reviewDueAt: { lt: new Date() }, ...signOff },
      ],
    },
    include: { client: { select: { name: true } } },
    orderBy: { scheduledFor: "asc" },
    take: 6,
  });
  if (posts.length === 0) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Content waiting on you</CardTitle>
        <Link href="/content" className="text-xs font-semibold text-primary hover:underline">
          View calendar
        </Link>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {posts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <Link href={`/content/${p.id}`} className="font-medium hover:underline">
                  {p.title}
                </Link>
                <p className="text-xs text-neutral-500">
                  {p.client.name} · {formatDate(p.scheduledFor)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isReviewOverdue(p) && <span className="text-xs font-medium text-destructive">Client overdue</span>}
                <StatusChip status={p.status} />
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
