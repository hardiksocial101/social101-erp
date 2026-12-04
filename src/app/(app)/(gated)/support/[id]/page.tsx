import Link from "next/link";
import { notFound } from "next/navigation";
import { replyTicket } from "@/app/actions/workplace";
import { ReplyForm } from "@/components/workplace/reply-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { formatDateTime } from "@/lib/date";
import { AUDIENCE_LABEL, findTicket } from "@/lib/tickets";
import { cn, humanize } from "@/lib/utils";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireModule("support");
  const t = await findTicket(session, (await params).id);
  if (!t) notFound();
  const handler = t.raisedById !== session.employeeId;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/support" className="eyebrow hover:underline">Support</Link>
          <h1 className="page-title mt-1 break-words">{t.subject}</h1>
          <p className="text-sm text-neutral-500">
            {t.client ? `${t.clientName} (${t.client.name})` : `${t.raisedBy?.firstName} ${t.raisedBy?.lastName}`} · to {AUDIENCE_LABEL[t.audience]} · {formatDateTime(t.createdAt)}
          </p>
        </div>
        <Badge variant={t.status === "OPEN" ? "destructive" : "default"}>{humanize(t.status)}</Badge>
      </div>
      <Card><CardContent className="text-sm break-words whitespace-pre-wrap">{t.body}</CardContent></Card>
      <ul className="space-y-3">
        {t.messages.filter((m) => handler || !m.internal).map((m) => (
          <li key={m.id} className={cn("rounded-2xl border p-3 text-sm", m.internal ? "border-dashed bg-muted" : "bg-card")}>
            <p className="text-xs text-neutral-500">
              <span className="font-semibold text-foreground">{m.author ? `${m.author.firstName} ${m.author.lastName}` : m.clientName}</span> · {formatDateTime(m.createdAt)}{m.internal && " · internal note"}
            </p>
            <p className="break-words whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ul>
      <Card><CardContent><ReplyForm key={t.messages.length} action={replyTicket.bind(null, t.id)} handler={handler} status={t.status} /></CardContent></Card>
    </div>
  );
}
