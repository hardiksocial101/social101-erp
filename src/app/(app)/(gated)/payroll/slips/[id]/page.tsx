import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { PrintButton } from "@/components/payroll/buttons";
import { AdjustForm } from "@/components/payroll/forms";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { record, nameOf } from "@/lib/audit";
import { verifySession } from "@/lib/dal";
import { hoursRows, monthLabel, rupees, type Breakdown, type Line } from "@/lib/payroll";
import { canRunPayroll } from "@/lib/payroll-data";
import { prisma } from "@/lib/prisma";

export default async function PayslipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await verifySession();
  const slip = await prisma.payslip.findUnique({ where: { id }, include: { payrollRun: true } });
  const manage = canRunPayroll(session.role);
  // People see only their own payslips, and only once the month is finalised.
  const visible = slip && (manage || (slip.employeeId === session.employeeId && slip.payrollRun.status !== "DRAFT"));
  if (!slip || !visible) notFound();
  if (slip.employeeId !== session.employeeId) await record(session, "VIEWED", `Opened the payslip of ${await nameOf(slip.employeeId)}`);

  const detail = JSON.parse(slip.breakdown) as Breakdown;
  const month = monthLabel(slip.payrollRun.year, slip.payrollRun.month);

  const table = (title: string, lines: Line[], total: number) => (
    <div>
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <dl className="space-y-1.5 text-sm">
        {lines.map((l, i) => (
          <div key={`${l.label}-${i}`} className="flex justify-between gap-3">
            <dt className="text-neutral-500">{l.label}</dt>
            <dd className="tabular-nums">{rupees(l.amount)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t pt-1.5 font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{rupees(total)}</dd>
        </div>
      </dl>
    </div>
  );

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={manage ? `/payroll/runs/${slip.payrollRunId}` : "/payroll"} className="eyebrow hover:underline">
          Back to payroll
        </Link>
        <div className="flex gap-2">
          <FileLink href={`/api/payslips/${slip.id}/pdf`} mime="application/pdf" name="Payslip" className={buttonVariants({ variant: "outline" })}>View PDF</FileLink>
          <PrintButton />
        </div>
      </div>

      <Card className="print:shadow-none">
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
            <Logo />
            <div className="text-right">
              <p className="text-lg font-bold">Payslip</p>
              <p className="text-sm text-neutral-500">{month}{slip.payrollRun.status === "DRAFT" && " · draft"}</p>
            </div>
          </div>
          <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {[
              ["Name", detail.employee.name],
              ["Employee code", detail.employee.code],
              ["Designation", detail.employee.designation],
              ["Department", detail.employee.department || "—"],
              ["Days in month", String(detail.daysInMonth)],
              ["Unpaid days", String(slip.lopDays)],
              ...hoursRows(detail.hours),
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-neutral-500">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-6 sm:grid-cols-2 print:grid-cols-2">
            {table("Earnings", detail.earnings, slip.grossPay)}
            {table("Deductions", detail.deductionLines, slip.deductions)}
          </div>
          {detail.claims && detail.claims.length > 0 && table("Reimbursements (not taxed)", detail.claims, slip.reimbursements)}
          <div className="flex items-center justify-between rounded-2xl bg-accent p-4">
            <span className="font-semibold">Net pay</span>
            <span className="text-2xl font-bold tabular-nums">{rupees(slip.netPay)}</span>
          </div>
          {detail.employer.length > 0 && (
            <p className="text-xs text-neutral-500">
              Paid by the company in addition: {detail.employer.map((l) => `${l.label} ${rupees(l.amount)}`).join(", ")}.
            </p>
          )}
        </CardContent>
      </Card>

      {manage && slip.payrollRun.status === "DRAFT" && (
        <Card className="print:hidden">
          <CardHeader>
            <CardTitle>Adjust this month</CardTitle>
          </CardHeader>
          <CardContent>
            <AdjustForm key={slip.breakdown} payslipId={slip.id} values={{ lopDays: slip.lopDays, bonus: slip.bonus, tds: slip.tds, otherDeduction: slip.otherDeduction }} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
