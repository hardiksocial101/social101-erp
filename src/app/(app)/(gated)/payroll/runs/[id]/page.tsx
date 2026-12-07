import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { RunActions } from "@/components/payroll/buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { verifySession } from "@/lib/dal";
import { record } from "@/lib/audit";
import { requireModule } from "@/lib/access";
import { monthLabel, rupees, type Breakdown } from "@/lib/payroll";
import { payrollCandidates, requirePayroll } from "@/lib/payroll-data";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";
import { formatHours } from "@/lib/work-hours";

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("payroll");
  const { id } = await params;
  const session = await requirePayroll();
  const run = await prisma.payrollRun.findUnique({ where: { id }, include: { payslips: true } });
  if (!run) notFound();

  await record(await verifySession(), "VIEWED", `Opened payroll for ${monthLabel(run.year, run.month)}`);
  const slips = run.payslips
    .map((p) => {
      const detail = JSON.parse(p.breakdown) as Breakdown;
      return { ...p, who: detail.employee, hours: detail.hours };
    })
    .sort((a, b) => a.who.name.localeCompare(b.who.name));
  const total = (key: "grossPay" | "deductions" | "netPay") => rupees(slips.reduce((sum, p) => sum + p[key], 0));
  const missing = run.status === "DRAFT" ? (await payrollCandidates(run.year, run.month)).missing : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/payroll" className="eyebrow hover:underline">
            Payroll
          </Link>
          <h1 className="page-title mt-1">{monthLabel(run.year, run.month)}</h1>
          <p className="text-sm text-neutral-500">
            {slips.length} {slips.length === 1 ? "person" : "people"} · net {total("netPay")} · <Badge variant={run.status === "DRAFT" ? "secondary" : "default"}>{humanize(run.status)}</Badge>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" nativeButton={false} render={<a href={`/api/payroll/${run.id}/csv`}><Download /> Spreadsheet</a>} />
          <Button variant="outline" nativeButton={false} render={<a href={`/api/payroll/${run.id}/zip`}><Download /> All payslips (PDF)</a>} />
          <RunActions runId={run.id} status={run.status} isAdmin={session.role === "ADMIN"} />
        </div>
      </div>

      {missing.length > 0 && (
        <p className="rounded-2xl border border-primary/30 bg-accent p-4 text-sm">
          Not included because no salary is set up: {missing.map((e) => `${e.firstName} ${e.lastName}`).join(", ")}.
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Hours</TableHead>
              <TableHead>Unpaid days</TableHead>
              <TableHead>Gross</TableHead>
              <TableHead>Deductions</TableHead>
              <TableHead>Net pay</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {slips.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">
                  <Link href={`/payroll/slips/${p.id}`} className="hover:underline">
                    {p.who.name}
                  </Link>
                  <div className="text-xs text-neutral-400">{p.who.code}</div>
                </TableCell>
                <TableCell className="text-sm tabular-nums">{p.hours ? `${formatHours(p.hours.paid)} of ${formatHours(p.hours.target)}` : "—"}</TableCell>
                <TableCell className={p.lopDays > 0 ? "font-semibold text-destructive" : ""}>{p.lopDays}</TableCell>
                <TableCell className="tabular-nums">{rupees(p.grossPay)}</TableCell>
                <TableCell className="tabular-nums">{rupees(p.deductions)}</TableCell>
                <TableCell className="font-semibold tabular-nums">{rupees(p.netPay)}</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="font-semibold">Total</TableCell>
              <TableCell />
              <TableCell />
              <TableCell className="font-semibold tabular-nums">{total("grossPay")}</TableCell>
              <TableCell className="font-semibold tabular-nums">{total("deductions")}</TableCell>
              <TableCell className="font-semibold tabular-nums">{total("netPay")}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
      {run.status === "DRAFT" && (
        <p className="text-xs text-neutral-500">
          Unpaid days come from hours: the share of the month&apos;s working hours not covered by hours worked and paid leave. Open a name to
          change unpaid days, add a bonus or enter other deductions. Net pay includes approved reimbursements; if claims were
          approved or changed since this run was prepared, press Recalculate before finalising.
        </p>
      )}
    </div>
  );
}
