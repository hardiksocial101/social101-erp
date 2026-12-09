import Link from "next/link";
import { selectClass } from "@/components/agency/ui";
import { AssetForm, CancelRequest, RequestDecision } from "@/components/assets/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireModule } from "@/lib/access";
import { ASSET_CATEGORIES, ASSET_STATUS, canManageAssets, categoryLabel, statusLabel } from "@/lib/assets";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

type Search = { q?: string; category?: string; status?: string };

const STATUS_STYLE: Record<string, string> = {
  AVAILABLE: "bg-[#e3f1e6] text-success",
  ALLOCATED: "bg-[#f6e6dc] text-primary",
  REPAIR: "bg-[#fbf0d9] text-warning",
  LOST: "bg-[#f5dede] text-destructive",
  RETIRED: "bg-neutral-200 text-neutral-600",
};

export default async function AssetsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireModule("assets");
  const manage = canManageAssets(session.role);
  const search = await searchParams;
  const q = search.q?.trim();
  const today = dateOnly();

  const [assets, mine, requests, waiting] = await Promise.all([
    prisma.asset.findMany({
      where: {
        ...(q && { OR: [{ name: { contains: q } }, { tag: { contains: q } }, { serial: { contains: q } }] }),
        ...(search.category && search.category in ASSET_CATEGORIES && { category: search.category }),
        ...(search.status && search.status in ASSET_STATUS && { status: search.status }),
      },
      include: { allocations: { where: { returnedAt: null }, include: { employee: { select: { firstName: true, lastName: true } } } }, _count: { select: { requests: { where: { status: "PENDING" } } } } },
      orderBy: [{ category: "asc" }, { tag: "asc" }],
    }),
    prisma.assetAllocation.findMany({ where: { employeeId: session.employeeId, returnedAt: null }, include: { asset: true }, orderBy: { allocatedAt: "desc" } }),
    prisma.assetRequest.findMany({ where: { requestedById: session.employeeId, status: "PENDING" }, include: { asset: true }, orderBy: { createdAt: "desc" } }),
    manage
      ? prisma.assetRequest.findMany({
          where: { status: "PENDING" },
          include: { asset: { select: { id: true, name: true, tag: true, status: true } }, requestedBy: { select: { firstName: true, lastName: true } } },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const counts = { all: assets.length, out: assets.filter((a) => a.status === "ALLOCATED").length, free: assets.filter((a) => a.status === "AVAILABLE").length };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Company assets</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Equipment the company owns, who has it now, and every hand-over and return. Ask for anything you need, and HR hands it over and records it back.
          {" "}{counts.all} items · {counts.out} out · {counts.free} available.
        </p>
      </div>

      {mine.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>With you</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {mine.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                  <Link href={`/assets/${a.assetId}`} className="font-medium hover:underline">
                    {a.asset.name} <span className="text-neutral-500">({a.asset.tag})</span>
                  </Link>
                  <span className={a.dueBackOn && a.dueBackOn < today ? "text-destructive" : "text-neutral-500"}>
                    since {formatDate(a.allocatedAt)}
                    {a.dueBackOn ? ` · back by ${formatDate(a.dueBackOn)}${a.dueBackOn < today ? " (overdue)" : ""}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {requests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your requests</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <Link href={`/assets/${r.assetId}`} className="font-medium hover:underline">{r.asset.name}</Link>{" "}
                    <span className="text-neutral-500">from {formatDate(r.neededFrom)} · waiting for HR</span>
                  </span>
                  <CancelRequest requestId={r.id} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {manage && waiting.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Requests waiting ({waiting.length})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {waiting.map((r) => (
              <div key={r.id} className="py-3 text-sm first:pt-0 last:pb-0">
                <p>
                  <strong>{r.requestedBy.firstName} {r.requestedBy.lastName}</strong> asks for{" "}
                  <Link href={`/assets/${r.asset.id}`} className="font-medium underline">{r.asset.name} ({r.asset.tag})</Link> from {formatDate(r.neededFrom)}
                  {r.neededUntil ? ` to ${formatDate(r.neededUntil)}` : ""}: {r.purpose}
                </p>
                <RequestDecision requestId={r.id} canHandOver={r.asset.status === "AVAILABLE"} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <form className="flex flex-wrap items-end gap-2">
        <input name="q" defaultValue={q} placeholder="Search name, tag or serial" aria-label="Search" className={cn(selectClass, "w-64")} />
        <select name="category" defaultValue={search.category ?? ""} aria-label="Type" className={cn(selectClass, "w-48")}>
          <option value="">All types</option>
          {Object.entries(ASSET_CATEGORIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select name="status" defaultValue={search.status ?? ""} aria-label="Status" className={cn(selectClass, "w-44")}>
          <option value="">Any status</option>
          {Object.entries(ASSET_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button type="submit" variant="outline">Filter</Button>
      </form>

      <Card>
        <CardContent className="pt-6">
          {assets.length === 0 ? (
            <p className="text-sm text-neutral-500">{q || search.category || search.status ? "Nothing matches." : "No equipment listed yet."}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tag</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>With</TableHead>
                  <TableHead>Back by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assets.map((a) => {
                  const holder = a.allocations[0];
                  return (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono text-xs">{a.tag}</TableCell>
                      <TableCell>
                        <Link href={`/assets/${a.id}`} className="font-medium hover:underline">{a.name}</Link>
                        {a._count.requests > 0 && <Badge variant="secondary" className="ml-2">{a._count.requests} asking</Badge>}
                      </TableCell>
                      <TableCell>{categoryLabel(a.category)}</TableCell>
                      <TableCell>
                        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", STATUS_STYLE[a.status])}>{statusLabel(a.status)}</span>
                      </TableCell>
                      <TableCell>{holder ? `${holder.employee.firstName} ${holder.employee.lastName}` : "—"}</TableCell>
                      <TableCell className={holder?.dueBackOn && holder.dueBackOn < today ? "text-destructive" : undefined}>{holder?.dueBackOn ? formatDate(holder.dueBackOn) : "—"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {manage && (
        <Card>
          <CardHeader>
            <CardTitle>Add equipment</CardTitle>
          </CardHeader>
          <CardContent>
            <AssetForm />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
