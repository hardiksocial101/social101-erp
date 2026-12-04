import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addCashEntry } from "@/app/actions/finance";
import { ActionForm } from "@/components/agency/action-form";
import { VoidEntry } from "@/components/finance/row-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileLink } from "@/components/viewer/file-link";
import { isMonthKey, monthKey, monthRange, shiftMonth } from "@/lib/content";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { CASH_CATEGORIES, isFinance } from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

const amount = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default async function CashPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const session = await verifySession();
  if (!(await isFinance(session))) redirect("/dashboard");
  const today = dateOnly();
  const asked = (await searchParams).month;
  const month = isMonthKey(asked) ? asked : monthKey(today);
  const { start, end } = monthRange(month);

  const sums = async (before?: Date) => {
    const rows = await prisma.cashEntry.groupBy({ by: ["direction"], _sum: { amount: true }, where: { voidedAt: null, ...(before && { date: { lt: before } }) } });
    return rows.reduce((s, r) => s + (r.direction === "IN" ? 1 : -1) * (r._sum.amount ?? 0), 0);
  };
  const [opening, now, entries, clients] = await Promise.all([
    sums(start),
    sums(),
    prisma.cashEntry.findMany({
      where: { date: { gte: start, lt: end } },
      select: { id: true, number: true, date: true, direction: true, amount: true, party: true, category: true, description: true, fileName: true, mimeType: true, voidedAt: true, voidReason: true, vendorRequestId: true, client: { select: { name: true } }, createdBy: { select: { firstName: true } }, voidedBy: { select: { firstName: true } } },
      orderBy: [{ date: "asc" }, { number: "asc" }],
    }),
    prisma.client.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const live = entries.filter((e) => !e.voidedAt);
  const received = live.filter((e) => e.direction === "IN").reduce((s, e) => s + e.amount, 0);
  const paid = live.filter((e) => e.direction === "OUT").reduce((s, e) => s + e.amount, 0);
  const balances = new Map<string, number>();
  live.reduce((balance, e) => {
    const next = balance + (e.direction === "IN" ? e.amount : -e.amount);
    balances.set(e.id, next);
    return next;
  }, opening);

  const arrow = "grid size-9 place-items-center rounded-full border border-input bg-card hover:bg-accent";
  const kinds = [...CASH_CATEGORIES.IN.map((c) => [`IN|${c}`, `Money in · ${c}`]), ...CASH_CATEGORIES.OUT.map((c) => [`OUT|${c}`, `Money out · ${c}`])] as [string, string][];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Cash register</h1>
          <p className="text-sm text-neutral-500">Cash in hand now: <span className={cn("font-semibold", now < 0 ? "text-destructive" : "text-neutral-900")}>{amount(now)}</span></p>
        </div>
        <Button variant="outline" nativeButton={false} render={<a href={`/api/exports/cash?from=${start.toISOString().slice(0, 10)}&to=${new Date(end.getTime() - 86_400_000).toISOString().slice(0, 10)}`}>Download this month</a>} />
      </div>
      {now < 0 && <p role="alert" className="rounded-xl border border-destructive/30 bg-[#fbe4e1] p-3 text-sm text-destructive">The register shows less than zero. Check for a missing receipt or an opening balance that hasn&apos;t been entered.</p>}

      <div className="flex items-center gap-3">
        <Link href={`/cash?month=${shiftMonth(month, -1)}`} aria-label="Previous month" className={arrow}><ChevronLeft className="size-4" /></Link>
        <span className="font-semibold">{start.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
        <Link href={`/cash?month=${shiftMonth(month, 1)}`} aria-label="Next month" className={arrow}><ChevronRight className="size-4" /></Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Opening", opening], ["Received", received], ["Paid out", paid], ["Closing", opening + received - paid]].map(([label, value]) => (
          <Card key={label as string}><CardContent><p className="text-xs font-semibold text-neutral-500 uppercase">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{amount(value as number)}</p></CardContent></Card>
        ))}
      </div>

      <Card>
        <CardContent className="relative overflow-x-auto">
          {entries.length === 0 ? <p className="text-sm text-neutral-500">No cash recorded this month.</p> : (
            <table className="w-full min-w-[44rem] text-sm">
              <thead><tr className="text-left text-xs text-neutral-500"><th className="py-2 pr-3 font-medium">No.</th><th className="pr-3 font-medium">Date</th><th className="pr-3 font-medium">Details</th><th className="pr-3 text-right font-medium">In</th><th className="pr-3 text-right font-medium">Out</th><th className="pr-3 text-right font-medium">Balance</th><th className="font-medium"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y">
                {entries.map((e) => (
                  <tr key={e.id} className={cn("align-top", e.voidedAt && "text-neutral-400")}>
                    <td className="py-2 pr-3 tabular-nums">{e.number}</td>
                    <td className="pr-3 py-2 whitespace-nowrap">{formatDate(e.date)}</td>
                    <td className="py-2 pr-3">
                      <p className={cn("font-medium break-words", e.voidedAt && "line-through")}>{e.party}</p>
                      <p className="text-xs text-neutral-500">{[e.category, e.client?.name, e.description].filter(Boolean).join(" · ")} · by {e.createdBy.firstName}</p>
                      {e.fileName && <FileLink href={`/api/cash/${e.id}`} mime={e.mimeType} name={e.fileName} className="text-xs font-semibold text-primary hover:underline">Receipt</FileLink>}
                      {e.voidedAt && <p className="text-xs">Void: {e.voidReason} ({e.voidedBy?.firstName})</p>}
                    </td>
                    <td className={cn("py-2 pr-3 text-right tabular-nums", e.voidedAt ? "line-through" : "text-success")}>{e.direction === "IN" && amount(e.amount)}</td>
                    <td className={cn("py-2 pr-3 text-right tabular-nums", e.voidedAt ? "line-through" : "text-destructive")}>{e.direction === "OUT" && amount(e.amount)}</td>
                    <td className="py-2 pr-3 text-right font-medium tabular-nums">{balances.has(e.id) && amount(balances.get(e.id)!)}</td>
                    <td className="py-2">{!e.voidedAt && <VoidEntry id={e.id} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Card className="max-w-3xl">
        <CardHeader><CardTitle>Record cash</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={addCashEntry} submit="Record" resetKey={entries.length} fields={[
            { name: "entry", label: "What was it?", type: "select", options: kinds, defaultValue: "IN|Client payment" },
            { name: "date", label: "Date", type: "date", required: true, defaultValue: today.toISOString().slice(0, 10) },
            { name: "amount", label: "Amount (₹)", type: "number", required: true },
            { name: "party", label: "Received from / paid to", required: true },
            { name: "clientId", label: "Client (optional)", type: "select", options: [["", "No client"], ...clients.map((c) => [c.id, c.name] as [string, string])] },
            { name: "description", label: "Note", type: "textarea" },
            { name: "file", label: "Receipt (PDF or photo)", type: "file", accept: ".pdf,.png,.jpg,.jpeg", wide: true },
          ]} />
          <p className="mt-3 text-xs text-neutral-500">To start the register, record the cash in hand as “Money in · Opening balance”. Entries can&apos;t be edited or deleted; void a wrong one and record it again.</p>
        </CardContent>
      </Card>
    </div>
  );
}
