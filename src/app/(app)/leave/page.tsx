import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LeaveRequestForm } from "@/components/leave/leave-request-form";
import { ApprovalActions } from "@/components/leave/approval-actions";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate } from "@/lib/date";
import { ensureLeaveBalances } from "@/lib/leave-balances";

const statusVariant = {
  PENDING: "secondary",
  APPROVED: "default",
  REJECTED: "destructive",
  CANCELLED: "secondary",
} as const;

export default async function LeavePage() {
  const session = await verifySession();
  const year = dateOnly().getUTCFullYear();
  await ensureLeaveBalances(session.employeeId, year);

  const [leaveTypes, balances, myRequests] = await Promise.all([
    prisma.leaveType.findMany({ orderBy: { name: "asc" } }),
    prisma.leaveBalance.findMany({
      where: { employeeId: session.employeeId, year },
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Leave</h1>
        <p className="text-sm text-neutral-500">{year} leave balances and requests</p>
      </div>

      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">My Leave</TabsTrigger>
          {canApprove && <TabsTrigger value="approvals">Approvals ({pendingApprovals.length})</TabsTrigger>}
        </TabsList>

        <TabsContent value="mine" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {balances.map((b) => (
              <Card key={b.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-neutral-500">{b.leaveType.name}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold text-neutral-900">
                    {b.allocated + b.carriedOver - b.used}
                    <span className="text-sm font-normal text-neutral-400"> / {b.allocated + b.carriedOver} days</span>
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-neutral-500">Request leave</CardTitle>
              </CardHeader>
              <CardContent>
                <LeaveRequestForm leaveTypes={leaveTypes} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-neutral-500">My requests</CardTitle>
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
                          <Badge variant={statusVariant[r.status as keyof typeof statusVariant]}>{r.status}</Badge>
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
                <CardTitle className="text-sm font-medium text-neutral-500">Pending approvals</CardTitle>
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
