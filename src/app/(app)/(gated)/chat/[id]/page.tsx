import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { addMembers, leaveChannel, removeFromClientChannel } from "@/app/actions/chat";
import { Conversation } from "@/components/chat/conversation";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/access";
import { accessibleChannel, channelMessages, channelTitle } from "@/lib/chat";
import { prisma } from "@/lib/prisma";

export default async function ChannelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("chat");
  const channel = await accessibleChannel(session.employeeId, id);
  if (!channel) notFound();

  const title = channelTitle(channel, session.employeeId);
  const isAdmin = session.role === "ADMIN";
  // A client's channel follows its team, so only an admin changes who else is in it.
  const canAdd = channel.kind === "PRIVATE" && (!channel.clientId || isAdmin);
  const outsiders =
    canAdd
      ? await prisma.employee.findMany({
          where: { status: { not: "EXITED" }, id: { notIn: channel.members.map((m) => m.employeeId) } },
          orderBy: { firstName: "asc" },
        })
      : [];
  const mentionable = (
    await prisma.employee.findMany({
      where: {
        status: { not: "EXITED" },
        id: { not: session.employeeId },
        ...(channel.kind !== "PUBLIC" && { AND: { id: { in: channel.members.map((m) => m.employeeId) } } }),
      },
      orderBy: { firstName: "asc" },
    })
  ).map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }));
  const canLeave = channel.isMember && channel.kind !== "DIRECT" && channel.uniqueKey !== "name:general" && (!channel.clientId || isAdmin);
  const added = channel.clientId && isAdmin ? channel.members.filter((m) => !m.byTeam && m.employeeId !== session.employeeId) : [];

  return (
    <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Link href="/chat" aria-label="Back to conversations" className="grid size-8 place-items-center rounded-full hover:bg-muted md:hidden">
          <ArrowLeft className="size-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{channel.kind === "DIRECT" ? title : `# ${title}`}</h2>
          <p className="truncate text-xs text-neutral-500">
            {channel.kind === "DIRECT"
              ? "Private conversation"
              : channel.kind === "PRIVATE"
                ? `${channel.clientId ? "Client team" : "Private"} · ${channel.members.map((m) => m.employee.firstName).join(", ")}`
                : (channel.topic ?? "Open to everyone")}
          </p>
        </div>
        {(outsiders.length > 0 || canLeave || added.length > 0) && (
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-full border border-input px-3 py-1.5 text-xs font-medium hover:bg-accent">
              Manage
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-64 space-y-3 rounded-2xl border bg-popover p-3 shadow-xl">
              {outsiders.length > 0 && (
                <form action={addMembers.bind(null, channel.id)} className="space-y-2">
                  <p className="text-xs font-semibold">Add people</p>
                  <div className="max-h-40 space-y-1 overflow-y-auto">
                    {outsiders.map((e) => (
                      <label key={e.id} className="flex cursor-pointer items-center gap-2 text-sm">
                        <input type="checkbox" name="memberIds" value={e.id} className="size-4 accent-[#c4531a]" />
                        {e.firstName} {e.lastName}
                      </label>
                    ))}
                  </div>
                  <Button type="submit" size="sm">
                    Add
                  </Button>
                </form>
              )}
              {added.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold">Added by an admin</p>
                  {added.map((m) => (
                    <form key={m.employeeId} action={removeFromClientChannel.bind(null, channel.id, m.employeeId)} className="flex items-center justify-between gap-2 text-sm">
                      <span>{m.employee.firstName} {m.employee.lastName}</span>
                      <Button type="submit" size="xs" variant="outline">Remove</Button>
                    </form>
                  ))}
                </div>
              )}
              {canLeave && (
                <form action={leaveChannel.bind(null, channel.id)}>
                  <Button type="submit" size="sm" variant="destructive">
                    Leave channel
                  </Button>
                </form>
              )}
            </div>
          </details>
        )}
      </header>
      <Conversation
        key={channel.id}
        channelId={channel.id}
        me={session.employeeId}
        isAdmin={session.role === "ADMIN"}
        people={[...mentionable, { id: session.employeeId, name: session.name }]}
        title={channel.kind === "DIRECT" ? title : `#${title}`}
        initial={await channelMessages(channel.id)}
      />
    </section>
  );
}
