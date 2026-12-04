import Link from "next/link";
import { ArrowBigUp } from "lucide-react";
import { addIdea, planIdea, voteIdea } from "@/app/actions/workplace";
import { ActionForm } from "@/components/agency/action-form";
import { selectClass } from "@/components/agency/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { clientScope, ideaScope, postScope } from "@/lib/client-scope";
import { canOpen, requireModule } from "@/lib/access";
import { dateOnly, formatDate } from "@/lib/date";
import { workClients } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export default async function IdeasPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const session = await requireModule("ideas");
  const filter = (await searchParams).client;
  const [clients, plannable, ideas] = await Promise.all([
    prisma.client.findMany({ where: { status: { not: "CHURNED" }, AND: [clientScope(session)] }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    workClients(session),
    prisma.idea.findMany({
      where: { ...(filter === "company" ? { clientId: null } : filter ? { clientId: filter } : {}), AND: [ideaScope(session)] },
      include: { author: true, client: { select: { name: true } }, votes: { select: { employeeId: true } } },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
  ]);
  // Link to a planned post only for those who can open it.
  const openable = new Set(
    (await canOpen(session.role, "content"))
      ? (await prisma.socialPost.findMany({ where: { id: { in: ideas.flatMap((i) => (i.postId ? [i.postId] : [])) }, AND: [postScope(session)] }, select: { id: true } })).map((x) => x.id)
      : []
  );
  ideas.sort((a, b) => Number(a.status !== "OPEN") - Number(b.status !== "OPEN") || b.votes.length - a.votes.length);
  const canPlan = new Set(plannable.map((c) => c.id));
  const chip = (href: string, label: string, active: boolean) => (
    <Link key={href} href={href} className={cn("rounded-full border px-3.5 py-1.5 text-xs font-medium", active ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent")}>{label}</Link>
  );
  const today = dateOnly().toISOString().slice(0, 10);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Ideaboard</h1>
        <p className="text-sm text-neutral-500">Anyone can add an idea. Strategists pull them into the content calendar.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {chip("/ideas", "All", !filter)}
        {chip("/ideas?client=company", "Company", filter === "company")}
        {clients.map((c) => chip(`/ideas?client=${c.id}`, c.name, filter === c.id))}
      </div>
      <Card>
        <CardHeader><CardTitle>Add an idea</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={addIdea} submit="Add idea" resetKey={ideas.length} fields={[
            { name: "title", label: "Idea", required: true, wide: true },
            { name: "clientId", label: "For", type: "select", defaultValue: filter && filter !== "company" ? filter : "", options: [["", "Social101 (company)"], ...clients.map((c) => [c.id, c.name] as [string, string])], wide: true },
            { name: "body", label: "Details, references, links", type: "textarea" },
          ]} />
        </CardContent>
      </Card>
      <div className="space-y-3">
        {ideas.length === 0 && <p className="text-sm text-neutral-500">No ideas here yet.</p>}
        {ideas.map((i) => {
          const voted = i.votes.some((v) => v.employeeId === session.employeeId);
          const planFor = i.clientId ? canPlan.has(i.clientId) : plannable.length > 0;
          return (
            <div key={i.id} className="flex gap-3 rounded-2xl border bg-card p-4 text-sm">
              <form action={voteIdea.bind(null, i.id)}>
                <button type="submit" aria-pressed={voted} aria-label="Upvote" className={cn("flex w-12 cursor-pointer flex-col items-center rounded-xl border py-1.5 font-bold", voted ? "border-primary bg-accent text-primary" : "hover:bg-muted")}>
                  <ArrowBigUp className="size-5" />{i.votes.length}
                </button>
              </form>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold break-words">{i.title}</p>
                <p className="text-xs text-neutral-500">{i.client?.name ?? "Company"} · {i.author.firstName} {i.author.lastName} · {formatDate(i.createdAt)}</p>
                {i.body && <p className="break-words whitespace-pre-wrap text-neutral-700">{i.body}</p>}
                {i.status === "PLANNED" ? (
                  <p><Badge>On the calendar</Badge>{i.postId && openable.has(i.postId) && <Link href={`/content/${i.postId}`} className="ml-2 text-xs font-semibold text-primary hover:underline">Open post</Link>}</p>
                ) : planFor && (
                  <details>
                    <summary className="cursor-pointer text-xs font-semibold text-primary">Add to calendar</summary>
                    <form action={planIdea.bind(null, i.id)} className="mt-2 flex flex-wrap gap-2">
                      {!i.clientId && (
                        <select name="clientId" required aria-label="Client" className={cn(selectClass, "w-48")}>
                          {plannable.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                        </select>
                      )}
                      <Input name="date" type="date" required defaultValue={today} aria-label="Date" className="w-44" />
                      <Button type="submit">Create draft post</Button>
                    </form>
                  </details>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
