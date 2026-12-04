import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { clientScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { REQUEST_LABEL, REQUEST_STATUS, type RequestType } from "@/lib/agency";
import { dateOnly, formatDate } from "@/lib/date";
import { canManageClients } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const session = await requireModule("requests");
  const { client } = await searchParams;
  const me = session.employeeId;
  const include = { client: { select: { name: true } }, assignee: true } as const;
  const open = { ...(client && { clientId: client }), status: { not: "APPROVED" } };
  const reviewScope = { client: canManageClients(session.role) ? clientScope(session) : { OR: [{ teamLeaderId: me }, { accountManagerId: me }] } };

  const [mine, asked, review, done] = await Promise.all([
    prisma.workRequest.findMany({ where: { ...open, assigneeId: me }, include, orderBy: { dueDate: "asc" } }),
    prisma.workRequest.findMany({ where: { ...open, requestedById: me }, include, orderBy: { dueDate: "asc" } }),
    prisma.workRequest.findMany({ where: { ...(client && { clientId: client }), status: "SUBMITTED", ...reviewScope }, include, orderBy: { dueDate: "asc" } }),
    prisma.workRequest.findMany({ where: { ...(client && { clientId: client }), status: "APPROVED", OR: [{ assigneeId: me }, { requestedById: me }] }, include, orderBy: { updatedAt: "desc" }, take: 20 }),
  ]);
  const today = dateOnly();

  const list = (rows: typeof mine, empty: string) => (
    <div className="space-y-2">
      {rows.length === 0 && <p className="text-sm text-neutral-500">{empty}</p>}
      {rows.map((r) => (
        <Link key={r.id} href={`/requests/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 hover:bg-accent/50">
          <div className="min-w-0">
            <p className="text-sm font-semibold break-words">{r.title}</p>
            <p className="text-xs text-neutral-500">{r.client.name} · {REQUEST_LABEL[r.type as RequestType]} · {r.assignee.firstName} {r.assignee.lastName}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-xs ${r.dueDate < today && r.status !== "APPROVED" ? "font-semibold text-destructive" : "text-neutral-500"}`}>Due {formatDate(r.dueDate)}</span>
            <Badge variant={r.status === "CHANGES" ? "destructive" : r.status === "SUBMITTED" ? "default" : "secondary"}>{REQUEST_STATUS[r.status]}</Badge>
          </div>
        </Link>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Requests</h1>
          <p className="text-sm text-neutral-500">Design, video, ad creative, copy and website work.</p>
        </div>
        <Button nativeButton={false} render={<Link href={`/requests/new${client ? `?client=${client}` : ""}`}>New request</Link>} />
      </div>
      <Tabs defaultValue="mine">
        <TabsList className="h-auto max-w-full flex-wrap justify-start rounded-2xl *:flex-none *:px-3 *:py-1.5 group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="mine">For me ({mine.length})</TabsTrigger>
          <TabsTrigger value="asked">I asked ({asked.length})</TabsTrigger>
          <TabsTrigger value="review">To review ({review.length})</TabsTrigger>
          <TabsTrigger value="done">Done</TabsTrigger>
        </TabsList>
        <TabsContent value="mine">{list(mine, "Nothing assigned to you.")}</TabsContent>
        <TabsContent value="asked">{list(asked, "You have no open requests.")}</TabsContent>
        <TabsContent value="review">{list(review, "Nothing waiting for review.")}</TabsContent>
        <TabsContent value="done">{list(done, "Nothing approved yet.")}</TabsContent>
      </Tabs>
    </div>
  );
}
