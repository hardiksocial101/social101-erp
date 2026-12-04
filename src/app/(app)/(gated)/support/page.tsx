import Link from "next/link";
import { raiseTicket } from "@/app/actions/workplace";
import { ActionForm } from "@/components/agency/action-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { AUDIENCE_LABEL, STAFF_CATEGORIES, visibleTickets } from "@/lib/tickets";
import { humanize } from "@/lib/utils";

export default async function SupportPage() {
  const session = await requireModule("support");
  const tickets = await prisma.ticket.findMany({
    where: visibleTickets(session),
    include: { raisedBy: true, client: { select: { name: true } } },
    orderBy: [{ updatedAt: "desc" }],
    take: 150,
  });
  const mine = tickets.filter((t) => t.raisedById === session.employeeId);
  const inbox = tickets.filter((t) => t.raisedById !== session.employeeId);

  const list = (title: string, rows: typeof tickets, empty: string) => (
    <Card>
      <CardHeader><CardTitle>{title} ({rows.filter((t) => t.status !== "RESOLVED").length} open)</CardTitle></CardHeader>
      <CardContent>
        {rows.length === 0 && <p className="text-sm text-neutral-500">{empty}</p>}
        <ul className="divide-y">
          {[...rows].sort((a, b) => Number(a.status === "RESOLVED") - Number(b.status === "RESOLVED")).map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <Link href={`/support/${t.id}`} className="font-semibold hover:underline">{t.subject}</Link>
                <p className="text-xs text-neutral-500">
                  {t.client ? `Client: ${t.client.name}` : `${t.raisedBy?.firstName} ${t.raisedBy?.lastName}`} · to {AUDIENCE_LABEL[t.audience]} · {humanize(t.category)} · {formatDate(t.updatedAt)}
                </p>
              </div>
              <Badge variant={t.status === "OPEN" ? "destructive" : t.status === "RESOLVED" ? "secondary" : "default"}>{humanize(t.status)}</Badge>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Support</h1>
        <p className="text-sm text-neutral-500">Requests to HR or the CEO, and complaints or requests from your clients.</p>
      </div>
      {inbox.length > 0 && list("Inbox", inbox, "")}
      {list("My requests", mine, "You haven't raised anything.")}
      <Card>
        <CardHeader><CardTitle>New request</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={raiseTicket} submit="Send" fields={[
            { name: "audience", label: "Send to", type: "select", options: [["HR", "HR"], ["CEO", "CEO"]] },
            { name: "category", label: "About", type: "select", options: STAFF_CATEGORIES.map((c) => [c, c === "HR" || c === "IT" ? c : humanize(c)]) },
            { name: "subject", label: "Subject", required: true, wide: true },
            { name: "body", label: "Details", type: "textarea", required: true },
          ]} />
        </CardContent>
      </Card>
    </div>
  );
}
