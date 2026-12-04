import Link from "next/link";
import { NewRunForm, RulesForm } from "@/components/payroll/forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { monthLabel, rupees } from "@/lib/payroll";
import { canRunPayroll, payrollRules, toSalary } from "@/lib/payroll-data";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function PayrollPage() {
  const session = await verifySession();
  const manage = canRunPayroll(session.role);

  const mine = await prisma.payslip.findMany({
    where: { employeeId: session.employeeId, payrollRun: { status: { in: ["FINAL", "PAID"] } } },
    include: { payrollRun: true },
    orderBy: [{ payrollRun: { year: "desc" } }, { payrollRun: { month: "desc" } }],
  });

  const myPayslips = (
    <Card>
      <CardContent>
        {mine.length === 0 ? (
          <p className="text-sm text-neutral-500">Your payslips appear here once a month is finalised.</p>
        ) : (
          <ul className="divide-y">
            {mine.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <Link href={`/payroll/slips/${p.id}`} className="font-semibold hover:underline">
                  {monthLabel(p.payrollRun.year, p.payrollRun.month)}
                </Link>
                <span className="tabular-nums">{rupees(p.netPay)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );

  if (!manage) {
    return (
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="page-title">My payslips</h1>
          <p className="text-sm text-neutral-500">Only you, HR, the admins and the accountant can see these.</p>
        </div>
        {myPayslips}
      </div>
    );
  }

  const [runs, employees, rules] = await Promise.all([
    prisma.payrollRun.findMany({ include: { payslips: { select: { netPay: true } } }, orderBy: [{ year: "desc" }, { month: "desc" }] }),
    prisma.employee.findMany({
      where: { status: { not: "EXITED" } },
      include: { salaryStructures: { orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }], take: 1 } },
      orderBy: { firstName: "asc" },
    }),
    payrollRules(),
  ]);
  const withoutSalary = employees.filter((e) => e.salaryStructures.length === 0).length;
  const off = !rules.pfEnabled && !rules.esiEnabled && !rules.ptEnabled;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Payroll</h1>
        <p className="text-sm text-neutral-500">
          {withoutSalary > 0 ? `${withoutSalary} ${withoutSalary === 1 ? "person has" : "people have"} no salary set up yet.` : "Everyone has a salary set up."}
          {off && " No statutory deductions are switched on."}
        </p>
      </div>

      <Tabs defaultValue="runs">
        <TabsList className="h-auto max-w-full flex-wrap justify-start rounded-2xl *:flex-none *:px-3 *:py-1.5 group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="runs">Pay runs</TabsTrigger>
          <TabsTrigger value="salaries">Salaries</TabsTrigger>
          <TabsTrigger value="rules">Deductions</TabsTrigger>
          <TabsTrigger value="mine">My payslips</TabsTrigger>
        </TabsList>

        <TabsContent value="runs" className="space-y-4">
          <Card>
            <CardContent>
              <NewRunForm defaultMonth={dateOnly().toISOString().slice(0, 7)} />
            </CardContent>
          </Card>
          {runs.length > 0 && (
            <div className="overflow-hidden rounded-2xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead>People</TableHead>
                    <TableHead>Net pay</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-semibold">
                        <Link href={`/payroll/runs/${r.id}`} className="hover:underline">
                          {monthLabel(r.year, r.month)}
                        </Link>
                      </TableCell>
                      <TableCell>{r.payslips.length}</TableCell>
                      <TableCell className="tabular-nums">{rupees(r.payslips.reduce((s, p) => s + p.netPay, 0))}</TableCell>
                      <TableCell>
                        <Badge variant={r.status === "DRAFT" ? "secondary" : "default"}>{humanize(r.status)}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="salaries">
          <div className="overflow-hidden rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Monthly gross</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>
                    <span className="sr-only">Edit</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((e) => {
                  const s = e.salaryStructures[0];
                  const salary = s && toSalary(s);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">
                        {e.firstName} {e.lastName}
                      </TableCell>
                      <TableCell className="tabular-nums">{salary ? rupees(salary.basic + salary.hra + salary.special) : "—"}</TableCell>
                      <TableCell className="text-neutral-500">{s ? formatDate(s.effectiveFrom) : "—"}</TableCell>
                      <TableCell>
                        <Link href={`/payroll/salary/${e.id}`} className="font-semibold text-primary hover:underline">
                          {s ? "Change" : "Set up"}
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="rules">
          <Card className="max-w-2xl">
            <CardContent>
              <RulesForm rules={rules} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="mine" className="max-w-2xl">
          {myPayslips}
        </TabsContent>
      </Tabs>
    </div>
  );
}
