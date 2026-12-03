import Link from "next/link";
import { addJoiningLetter } from "@/app/actions/documents";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { verifySession } from "@/lib/dal";
import { formatDate } from "@/lib/date";
import { CATEGORY_LABEL, type DocumentCategory } from "@/lib/documents";
import { prisma } from "@/lib/prisma";

export default async function DocumentsPage() {
  const session = await verifySession();
  const isHr = session.role === "ADMIN" || session.role === "HR";

  const mine = await prisma.documentIssue.findMany({
    where: { employeeId: session.employeeId, revokedAt: null },
    include: { document: { select: { category: true, requiresAck: true } } },
    orderBy: { issuedAt: "desc" },
  });

  const myList = (
    <Card>
      <CardContent>
        {mine.length === 0 ? (
          <p className="text-sm text-neutral-500">Letters, SOPs and training that HR shares with you appear here.</p>
        ) : (
          <ul className="divide-y">
            {mine.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <Link href={`/documents/view/${i.id}`} className="font-semibold hover:underline">{i.title}</Link>
                  <p className="text-xs text-neutral-500">{CATEGORY_LABEL[i.document.category as DocumentCategory]} · {formatDate(i.issuedAt)}</p>
                </div>
                {i.acknowledgedAt ? (
                  <Badge variant="secondary">Acknowledged</Badge>
                ) : i.document.requiresAck ? (
                  <Badge variant="destructive">Please acknowledge</Badge>
                ) : !i.viewedAt ? (
                  <Badge>New</Badge>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );

  if (!isHr) {
    return (
      <div className="max-w-2xl space-y-6">
        <h1 className="page-title">Documents</h1>
        {myList}
      </div>
    );
  }

  const library = await prisma.document.findMany({
    select: {
      id: true, title: true, category: true, forNewStaff: true, requiresAck: true, archivedAt: true,
      issues: { where: { revokedAt: null }, select: { acknowledgedAt: true } },
    },
    orderBy: [{ archivedAt: "asc" }, { createdAt: "desc" }],
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Documents</h1>
          <p className="text-sm text-neutral-500">Joining letters, SOPs, policies and onboarding videos.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!library.some((d) => d.category === "LETTER") && (
            <form action={addJoiningLetter}>
              <Button type="submit" variant="outline">Start with a joining letter</Button>
            </form>
          )}
          <Button nativeButton={false} render={<Link href="/documents/new">New document</Link>} />
        </div>
      </div>

      <Tabs defaultValue="library">
        <TabsList>
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="mine">Issued to me</TabsTrigger>
        </TabsList>
        <TabsContent value="library">
          {library.length === 0 ? (
            <p className="text-sm text-neutral-500">Nothing in the library yet.</p>
          ) : (
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Document</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Issued</TableHead>
                    <TableHead>Acknowledged</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {library.map((d) => (
                    <TableRow key={d.id} className={d.archivedAt ? "opacity-50" : undefined}>
                      <TableCell className="font-medium">
                        <Link href={`/documents/${d.id}`} className="hover:underline">{d.title}</Link>
                        {d.forNewStaff && <Badge className="ml-2">New staff</Badge>}
                        {d.archivedAt && <Badge variant="secondary" className="ml-2">Archived</Badge>}
                      </TableCell>
                      <TableCell>{CATEGORY_LABEL[d.category as DocumentCategory]}</TableCell>
                      <TableCell>{d.issues.length}</TableCell>
                      <TableCell>{d.requiresAck ? `${d.issues.filter((i) => i.acknowledgedAt).length} of ${d.issues.length}` : "Not asked"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
        <TabsContent value="mine" className="max-w-2xl">{myList}</TabsContent>
      </Tabs>
    </div>
  );
}
