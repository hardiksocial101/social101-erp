import { FileLink } from "@/components/viewer/file-link";
import { notFound } from "next/navigation";
import { addKeyword, addSeoItem, moveSeoItem, recordRank } from "@/app/actions/growth";
import { ActionForm } from "@/components/agency/action-form";
import { ClientHeader } from "@/components/agency/client-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function SeoPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients");
  const { id } = await params;
  const a = await clientAccess(await verifySession(), id);
  if (!a) notFound();
  const today = dateOnly();
  const month = today.toISOString().slice(0, 7);
  const [keywords, items] = await Promise.all([
    prisma.seoKeyword.findMany({ where: { clientId: id }, include: { ranks: { orderBy: { date: "desc" }, take: 2 } }, orderBy: { keyword: "asc" } }),
    // This month's work, plus anything unfinished from before.
    prisma.seoItem.findMany({ where: { clientId: id, OR: [{ month }, { status: { not: "DONE" } }] }, orderBy: [{ status: "asc" }, { month: "asc" }] }),
  ]);

  return (
    <div className="space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/seo" />
      <Card>
        <CardHeader><CardTitle>Keyword rankings</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {keywords.length === 0 ? <p className="text-sm text-neutral-500">No keywords tracked yet.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Keyword</TableHead><TableHead>Position</TableHead><TableHead>Change</TableHead><TableHead>Goal</TableHead><TableHead>Checked</TableHead></TableRow></TableHeader>
              <TableBody>
                {keywords.map((k) => {
                  const [now, before] = k.ranks;
                  const change = now && before ? before.position - now.position : null;
                  return (
                    <TableRow key={k.id}>
                      <TableCell className="font-medium">
                        {k.targetUrl ? <a href={k.targetUrl} target="_blank" rel="noreferrer noopener" className="hover:underline">{k.keyword}</a> : k.keyword}
                      </TableCell>
                      <TableCell className="tabular-nums">{now?.position ?? "—"}</TableCell>
                      <TableCell className={change === null || change === 0 ? "text-neutral-500" : change > 0 ? "font-semibold text-success" : "font-semibold text-destructive"}>
                        {change === null ? "—" : change === 0 ? "No change" : change > 0 ? `▲ ${change}` : `▼ ${-change}`}
                      </TableCell>
                      <TableCell>{k.goalRank ? `Top ${k.goalRank}` : "—"}</TableCell>
                      <TableCell className="text-neutral-500">{now ? formatDate(now.date) : "—"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {a.canWork && (
            <div className="grid gap-6 border-t pt-4 lg:grid-cols-2">
              <ActionForm action={addKeyword.bind(null, id)} submit="Track keyword" resetKey={keywords.length} fields={[{ name: "keyword", label: "New keyword", required: true, wide: true }, { name: "targetUrl", label: "Target page" }, { name: "goalRank", label: "Goal position", type: "number" }]} />
              {keywords.length > 0 && (
                <ActionForm action={recordRank.bind(null, id)} submit="Record position" fields={[{ name: "keywordId", label: "Keyword", type: "select", options: keywords.map((k) => [k.id, k.keyword]), wide: true }, { name: "date", label: "Checked on", type: "date", required: true, defaultValue: today.toISOString().slice(0, 10) }, { name: "position", label: "Position", type: "number", required: true }]} />
              )}
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>SEO work</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {items.length === 0 && <p className="text-sm text-neutral-500">Nothing planned this month.</p>}
          <ul className="divide-y">
            {items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className={i.status === "DONE" ? "text-neutral-500 line-through" : "font-medium"}>{i.title}</p>
                  <p className="text-xs text-neutral-500">
                    {humanize(i.type)} · {i.month}
                    {i.url && <FileLink href={i.url} name={i.title} className="ml-2 text-primary hover:underline">Link</FileLink>}
                  </p>
                </div>
                {a.canWork && (
                  <div className="flex gap-1">
                    {(["TODO", "DOING", "DONE"] as const).map((status) => (
                      <form key={status} action={moveSeoItem.bind(null, id, i.id, status)}>
                        <Button type="submit" size="xs" variant={i.status === status ? "default" : "outline"}>{status === "TODO" ? "To do" : humanize(status)}</Button>
                      </form>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {a.canWork && (
            <div className="border-t pt-4">
              <ActionForm action={addSeoItem.bind(null, id)} submit="Add work item" resetKey={items.length} fields={[{ name: "title", label: "Work to do", required: true, wide: true }, { name: "type", label: "Type", type: "select", options: ["ON_PAGE", "TECHNICAL", "BACKLINK", "BLOG", "OTHER"].map((t) => [t, humanize(t)]) }, { name: "url", label: "Page or document link" }]} />
            </div>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-neutral-500">Positions are entered by hand. Automatic import from Search Console needs Google access.</p>
    </div>
  );
}
