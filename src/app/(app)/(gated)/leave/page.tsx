import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LeaveRequestForm } from "@/components/leave/leave-request-form";
import { ApprovalActions } from "@/components/leave/approval-actions";
import { verifySession } from "@/lib/dal";
import { leaveBetween, shortRange } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate } from "@/lib/date";
import { ensureLeaveBalances } from "@/lib/leave-balances";
import { leaveLedger, leaveStartMonth } from "@/lib/leave-ledger";
import { monthKey } from "@/lib/content";
import { humanize } from "@/lib/utils";

const statusVariant = {
  PENDING: "secondary",
  APPROVED: "default",
  REJECTED: "destructive",
  CANCELLED: "secondary",
} as const;

export default async function LeavePage() {
  const session = await verifySession();
  const year = dateOnly().getUTCFullYear();
  const key = monthKey(dateOnly());
  const startMonth = await leaveStartMonth();
  const monthly = key >= startMonth;
  if (!monthly) await ensureLeaveBalances(session.employeeId, year);

  const [leaveTypes, balances, myRequests] = await Promise.all([
    prisma.leaveType.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.leaveBalance.findMany({
      where: { employeeId: session.employeeId, year, leaveType: { active: true } },
      include: { leaveType: true },
    }),
    prisma.leaveRequest.findMany({
      where: { employeeId: session.employeeId },
      include: { leaveType: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const canApprove = session.role === "ADMIN" || session.role === "HR" || session.role === "MANAGER";

  let pendingApprovals: Array<{
    id: string;
    employeeId: string;
    leaveTypeId: string;
    days: number;
    reason: string;
    startDate: Date;
    endDate: Date;
    leaveType: { name: string };
    employee: { firstName: string; lastName: string };
  }> = [];

  if (canApprove) {
    const employeeFilter = session.role === "MANAGER" ? { managerId: session.employeeId } : {};
    pendingApprovals = await prisma.leaveRequest.findMany({
      where: { status: "PENDING", employee: employeeFilter },
      include: { leaveType: true, employee: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: "asc" },
    });
  }
  const others = await Promise.all(
    pendingApprovals.map(async (r) => [r.id, (await leaveBetween(r.startDate, r.endDate)).map((l) => `${l.employee.firstName} (${shortRange(l.startDate, l.endDate)})`).join(", ")] as const)
  );
  const alsoAway = new Map(others);
  const mine = monthly ? (await leaveLedger([session.employeeId], key)).get(session.employeeId) : undefined;
  const label = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

  // For each request waiting on a decision: how many of its days the person's allowance still covers.
  const paidLeft = new Map<string, number>();
  for (const r of pendingApprovals) {
    const k = monthKey(r.startDate);
    if (k < startMonth) continue;
    const month = (await leaveLedger([r.employeeId], k)).get(r.employeeId)?.get(r.leaveTypeId);
    if (month) paidLeft.set(r.id, month.left);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Leave</h1>
        <p className="text-sm text-neutral-500">
          {monthly ? label(key) : year} leave and requests · <Link href="/availability" className="font-semibold text-primary hover:underline">See who&apos;s away</Link>
        </p>
      </div>

      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">My Leave</TabsTrigger>
          {canApprove && <TabsTrigger value="approvals">Approvals ({pendingApprovals.length})</TabsTrigger>}
        </TabsList>

        <TabsContent value="mine" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {monthly
              ? leaveTypes.filter((t) => t.isPaid).map((t) => {
                  const m = mine?.get(t.id);
                  return (
                    <Card key={t.id}>
                      <CardHeader className="pb-2">
                        <CardTitle>{t.name}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="page-title">
                          {m?.left ?? 0}
                          <span className="text-sm font-normal text-neutral-400"> / {m?.available ?? 0} days left</span>
                        </p>
                        <p className="mt-1 text-xs text-neutral-500">
                          {m?.carried ? `${m.carried} carried over + ${m.available - m.carried} this month` : `${m?.available ?? 0} this month`}
                          {m?.pending ? ` · ${m.pending} waiting for approval` : ""}
                        </p>
                      </CardContent>
                    </Card>
                  );
                })
              : balances.map((b) => (
                  <Card key={b.id}>
                    <CardHeader className="pb-2">
                      <CardTitle>{b.leaveType.name}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="page-title">
                        {b.allocated + b.carriedOver - b.used}
                        <span className="text-sm font-normal text-neutral-400"> / {b.allocated + b.carriedOver} days</span>
                      </p>
                    </CardContent>
                  </Card>
                ))}
          </div>
          <p className="text-sm text-neutral-500">
            {monthly ? "Each month" : `From ${label(startMonth)}, each month`} brings{" "}
            {leaveTypes.filter((t) => t.isPaid).map((t) => `${t.monthlyDays} ${t.monthlyDays === 1 ? "day" : "days"} of ${t.name}`).join(" and ")} as standard. Days you don&apos;t use carry over to the
            next month. You can still take more, but days beyond what you have are unpaid.
          </p>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr]">
            <Card>
              <CardHeader>
                <CardTitle>Request leave</CardTitle>
              </CardHeader>
              <CardContent>
                <LeaveRequestForm leaveTypes={leaveTypes} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>My requests</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead>Dates</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {myRequests.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>{r.leaveType.name}</TableCell>
                        <TableCell className="text-sm text-neutral-500">
                          {formatDate(r.startDate)} – {formatDate(r.endDate)} ({r.days}d)
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant[r.status as keyof typeof statusVariant]}>{humanize(r.status)}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                    {myRequests.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-sm text-neutral-500">
                          No leave requests yet.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {canApprove && (
          <TabsContent value="approvals">
            <Card>
              <CardHeader>
                <CardTitle>Pending approvals</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Dates</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingApprovals.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          {r.employee.firstName} {r.employee.lastName}
                        </TableCell>
                        <TableCell>{r.leaveType.name}</TableCell>
                        <TableCell className="text-sm text-neutral-500">
                          {formatDate(r.startDate)} – {formatDate(r.endDate)} ({r.days}d)
                          {paidLeft.has(r.id) && (
                            <p className={`mt-1 text-xs whitespace-normal ${r.days > (paidLeft.get(r.id) ?? 0) ? "text-destructive" : "text-neutral-500"}`}>
                              {r.days > (paidLeft.get(r.id) ?? 0)
                                ? `${r.days - (paidLeft.get(r.id) ?? 0)} of these days would be unpaid (${paidLeft.get(r.id)} paid ${r.leaveType.name} left)`
                                : `Covered: ${paidLeft.get(r.id)} paid ${r.leaveType.name} left`}
                            </p>
                          )}
                          {alsoAway.get(r.id) && <p className="mt-1 text-xs whitespace-normal text-warning">Already away then: {alsoAway.get(r.id)}</p>}
                        </TableCell>
                        <TableCell className="text-sm text-neutral-500">{r.reason}</TableCell>
                        <TableCell>
                          <ApprovalActions requestId={r.id} />
                        </TableCell>
                      </TableRow>
                    ))}
                    {pendingApprovals.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-sm text-neutral-500">
                          Nothing pending.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
