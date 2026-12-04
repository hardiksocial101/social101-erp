import Link from "next/link";
import { notFound } from "next/navigation";
import { SalaryForm } from "@/components/payroll/forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { verifySession } from "@/lib/dal";
import { record } from "@/lib/audit";
import { requireModule } from "@/lib/access";
import { dateOnly, formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { salaryDefaults, toSalary, requirePayroll } from "@/lib/payroll-data";
import { prisma } from "@/lib/prisma";

export default async function SalaryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("payroll");
  const { id } = await params;
  await requirePayroll();
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: { salaryStructures: { orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }] } },
  });
  if (!employee) notFound();

  await record(await verifySession(), "VIEWED", `Opened the salary of ${employee.firstName} ${employee.lastName}`);
  const latest = employee.salaryStructures[0];
  const monthStart = `${dateOnly().toISOString().slice(0, 7)}-01`;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/payroll" className="eyebrow hover:underline">
          Payroll
        </Link>
        <h1 className="page-title mt-1">
          {employee.firstName} {employee.lastName}
        </h1>
        <p className="text-sm text-neutral-500">{employee.designation} · {employee.employeeCode}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{latest ? "New salary or revision" : "Set up salary"}</CardTitle>
        </CardHeader>
        <CardContent>
          <SalaryForm
            key={latest?.id ?? "new"}
            employeeId={employee.id}
            defaults={
              latest
                ? { ...toSalary(latest), ...salaryDefaults(latest), effectiveFrom: monthStart }
                : { basic: 0, hra: 0, special: 0, tds: 0, pfApplies: true, esiApplies: true, ptApplies: true, effectiveFrom: monthStart }
            }
          />
        </CardContent>
      </Card>
      {employee.salaryStructures.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>History</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {employee.salaryStructures.map((s) => {
                const salary = toSalary(s);
                return (
                  <li key={s.id} className="flex justify-between gap-3">
                    <span className="text-neutral-500">From {formatDate(s.effectiveFrom)}</span>
                    <span className="font-medium tabular-nums">{rupees(salary.basic + salary.hra + salary.special)} a month</span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
