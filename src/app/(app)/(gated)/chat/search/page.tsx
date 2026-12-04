import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireModule } from "@/lib/access";
import { channelTitle } from "@/lib/chat";
import { formatDateTime } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await requireModule("chat");
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);

  const results =
    q.length < 2
      ? []
      : await prisma.chatMessage.findMany({
          where: {
            deletedAt: null,
            OR: [{ body: { contains: q } }, { files: { some: { fileName: { contains: q } } } }],
            // Only conversations this person can read.
            channel: { OR: [{ kind: "PUBLIC" }, { members: { some: { employeeId: session.employeeId } } }] },
          },
          include: {
            author: true,
            files: { select: { fileName: true } },
            channel: { include: { members: { include: { employee: true } } } },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        });

  return (
    <section className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
      <Link href="/chat" className="text-sm font-semibold text-primary md:hidden">← Back</Link>
      <h2 className="text-lg font-semibold">Search messages</h2>
      <form className="flex gap-2">
        <Input name="q" defaultValue={q} minLength={2} required placeholder="Words or a file name" aria-label="Search" />
        <Button type="submit">Search</Button>
      </form>
      {q.length >= 2 && <p className="text-sm text-neutral-500">{results.length === 50 ? "Showing the latest 50 matches." : `${results.length} found.`}</p>}
      <ul className="space-y-2">
        {results.map((m) => (
          <li key={m.id}>
            <Link href={`/chat/${m.channelId}`} className="block rounded-xl border p-3 hover:bg-accent/60">
              <p className="text-xs text-neutral-500">
                {m.channel.kind === "DIRECT" ? channelTitle(m.channel, session.employeeId) : `#${m.channel.name}`} ·{" "}
                <strong>{m.system ? "Social101" : `${m.author.firstName} ${m.author.lastName}`}</strong> · {formatDateTime(m.createdAt)}
              </p>
              <p className="line-clamp-3 text-sm break-words whitespace-pre-wrap">{m.body || m.files.map((f) => f.fileName).join(", ")}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
