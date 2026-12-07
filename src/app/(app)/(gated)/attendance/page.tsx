import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckInCard } from "@/components/attendance/check-in-card";
import { AUTO_NOTE } from "@/lib/auto-checkout";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate, formatTime } from "@/lib/date";
import { humanize } from "@/lib/utils";

export default async function AttendancePage() {
  const session = await verifySession();
  const today = dateOnly();

  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

  const [todayRecord, weekRecords] = await Promise.all([
    prisma.attendanceRecord.findUnique({
      where: { employeeId_date: { employeeId: session.employeeId, date: today } },
    }),
    prisma.attendanceRecord.findMany({
      where: { employeeId: session.employeeId, date: { gte: sevenDaysAgo, lte: today } },
      orderBy: { date: "desc" },
    }),
  ]);

  const canSeeTeam = session.role === "ADMIN" || session.role === "HR" || session.role === "MANAGER";

  let teamRecords: Array<{
    employee: { firstName: string; lastName: string; employeeCode: string };
    checkIn: Date | null;
    checkOut: Date | null;
    status: string;
  }> = [];

  if (canSeeTeam) {
    const employeeFilter =
      session.role === "MANAGER" ? { managerId: session.employeeId } : {};
    const employees = await prisma.employee.findMany({
      where: { status: "ACTIVE", ...employeeFilter },
      select: { id: true, firstName: true, lastName: true, employeeCode: true },
      orderBy: { firstName: "asc" },
    });
    const records = await prisma.attendanceRecord.findMany({
      where: { date: today, employeeId: { in: employees.map((e) => e.id) } },
    });
    const recordByEmployee = new Map(records.map((r) => [r.employeeId, r]));
    teamRecords = employees.map((e) => {
      const r = recordByEmployee.get(e.id);
      return {
        employee: e,
        checkIn: r?.checkIn ?? null,
        checkOut: r?.checkOut ?? null,
        status: r?.checkIn ? "PRESENT" : "ABSENT",
      };
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Attendance</h1>
        <p className="text-sm text-neutral-500">{formatDate(today)}</p>
      </div>

      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">My Attendance</TabsTrigger>
          {canSeeTeam && <TabsTrigger value="team">Team</TabsTrigger>}
        </TabsList>

        <TabsContent value="mine" className="space-y-6">
          <div className="max-w-sm">
            <CheckInCard checkInTime={todayRecord?.checkIn ?? null} checkOutTime={todayRecord?.checkOut ?? null} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Last 7 days</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Check-in</TableHead>
                    <TableHead>Check-out</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {weekRecords.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{formatDate(r.date)}</TableCell>
                      <TableCell>{formatTime(r.checkIn)}</TableCell>
                      <TableCell>
                        {formatTime(r.checkOut)}
                        {r.notes?.includes(AUTO_NOTE) && <span className="block text-xs text-neutral-500">automatic</span>}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{humanize(r.status)}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {weekRecords.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-sm text-neutral-500">
                        No attendance records yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {canSeeTeam && (
          <TabsContent value="team">
            <Card>
              <CardHeader>
                <CardTitle>
                  {session.role === "MANAGER" ? "Your team, today" : "Everyone, today"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Check-in</TableHead>
                      <TableHead>Check-out</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {teamRecords.map((r) => (
                      <TableRow key={r.employee.employeeCode}>
                        <TableCell>
                          {r.employee.firstName} {r.employee.lastName}
                        </TableCell>
                        <TableCell>{formatTime(r.checkIn)}</TableCell>
                        <TableCell>{formatTime(r.checkOut)}</TableCell>
                        <TableCell>
                          <Badge variant={r.status === "PRESENT" ? "default" : "secondary"}>{humanize(r.status)}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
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
