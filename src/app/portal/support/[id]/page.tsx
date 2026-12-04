import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientReplyForm } from "@/components/portal/voice-forms";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/date";
import { requireClientUser } from "@/lib/portal-session";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function PortalTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireClientUser();
  // Limited to this client, and internal notes are never loaded.
  const ticket = await prisma.ticket.findFirst({
    where: { id: (await params).id, clientId: user.clientId },
    include: { messages: { where: { internal: false }, include: { author: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!ticket) notFound();
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8">
      <Link href="/portal" className="eyebrow hover:underline">Back to portal</Link>
      <div>
        <h1 className="page-title break-words">{ticket.subject}</h1>
        <p className="text-sm text-neutral-500">{humanize(ticket.category)} · {humanize(ticket.status)} · {formatDateTime(ticket.createdAt)}</p>
      </div>
      <Card><CardContent className="text-sm break-words whitespace-pre-wrap">{ticket.body}</CardContent></Card>
      {ticket.messages.map((m) => (
        <div key={m.id} className="rounded-2xl border bg-card p-3 text-sm">
          <p className="text-xs text-neutral-500">{m.author ? `${m.author.firstName} · Social101` : m.clientName} · {formatDateTime(m.createdAt)}</p>
          <p className="break-words whitespace-pre-wrap">{m.body}</p>
        </div>
      ))}
      <Card><CardContent><ClientReplyForm key={ticket.messages.length} ticketId={ticket.id} /></CardContent></Card>
    </div>
  );
}
