import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckInCard } from "@/components/attendance/check-in-card";
import { CorrectAttendanceForm } from "@/components/attendance/correct-form";
import { AUTO_NOTE } from "@/lib/auto-checkout";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate, formatTime } from "@/lib/date";
import { humanize } from "@/lib/utils";
import { monthHours, type MonthHours } from "@/lib/month-hours";
import { getSettings } from "@/lib/settings";
import { locationNeededToday, placeLabel, placeMapUrl } from "@/lib/in-time";
import { formatHours, shiftFor, workedMinutes } from "@/lib/work-hours";

const STATUS: Record<string, string> = { WFH: "Work from home" };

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
    employee: { id: string; firstName: string; lastName: string; employeeCode: string };
    checkIn: Date | null;
    checkOut: Date | null;
    status: string;
    place: string | null;
    map: string | null;
  }> = [];
  const seesWhere = session.role === "ADMIN" || session.role === "HR";
  let teamMonth = new Map<string, MonthHours>();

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
    teamMonth = await monthHours(employees.map((e) => e.id));
    teamRecords = employees.map((e) => {
      const r = recordByEmployee.get(e.id);
      return {
        employee: e,
        checkIn: r?.checkIn ?? null,
        place: placeLabel(r),
        map: r && seesWhere ? placeMapUrl(r) : null,
        checkOut: r?.checkOut ?? null,
        status: r?.checkIn ? (r.status === "WFH" ? "WFH" : "PRESENT") : "ABSENT",
      };
    });
  }

  const settings = await getSettings();
  const mine = (await monthHours([session.employeeId])).get(session.employeeId);
  const shift = shiftFor(today, settings);
  const twelve = (time: string) => new Date(`2000-01-01T${time}:00Z`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  const monthName = today.toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  const done = mine && mine.target ? Math.min(Math.round((mine.paid / mine.target) * 100), 100) : 0;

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
          <div className="grid gap-4 md:grid-cols-2">
            <CheckInCard
              checkInTime={todayRecord?.checkIn ?? null}
              checkOutTime={todayRecord?.checkOut ?? null}
              worked={todayRecord?.checkOut ? formatHours(workedMinutes(todayRecord)) : undefined}
              shift={shift ? `${twelve(shift.start)} to ${twelve(shift.end)}` : undefined}
              needLocation={await locationNeededToday(session.employeeId)}
              place={placeLabel(todayRecord)}
            />
            {mine && (
              <Card>
                <CardHeader>
                  <CardTitle>{monthName} hours</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>
                    <span className="text-2xl font-semibold">{formatHours(mine.paid)}</span>{" "}
                    <span className="text-neutral-500">of {formatHours(mine.target)}</span>
                  </p>
                  {(mine.leave > 0 || mine.penalty > 0) && (
                    <p className="text-xs text-neutral-500">
                      {formatHours(mine.worked)} worked
                      {mine.leave > 0 && ` + ${formatHours(mine.leave)} paid leave`}
                      {mine.penalty > 0 && ` − ${formatHours(mine.penalty)} for missed weekly reports`}
                    </p>
                  )}
                  <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={100} aria-label="Share of this month's hours done">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${done}%` }} />
                  </div>
                  <p className="text-neutral-500">
                    {mine.remaining > 0
                      ? `${formatHours(mine.remaining)} still to go${mine.daysLeft ? `, about ${formatHours(mine.remaining / mine.daysLeft)} a day over ${mine.daysLeft} working day${mine.daysLeft === 1 ? "" : "s"}` : ""}.`
                      : "This month's hours are complete."}
                  </p>
                  <p className="text-xs text-neutral-500">
                    Counts days with a check-in and check-out. Paid leave counts as that day&apos;s hours; leave beyond your allowance and a
                    missed weekly report don&apos;t. A forgotten check-out ends at your last use of the app that day. Sundays and holidays have
                    no hours.{mine.unpaidLeaveDays > 0 && ` ${mine.unpaidLeaveDays} day${mine.unpaidLeaveDays === 1 ? "" : "s"} of leave this month ${mine.unpaidLeaveDays === 1 ? "is" : "are"} unpaid.`}
                  </p>
                </CardContent>
              </Card>
            )}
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
                    <TableHead>Hours</TableHead>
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
                      <TableCell>{r.checkIn && r.checkOut ? formatHours(workedMinutes(r)) : "—"}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{STATUS[r.status] ?? humanize(r.status)}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {weekRecords.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-sm text-neutral-500">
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
          <TabsContent value="team" className="space-y-6">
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
                      <TableHead>This month</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {teamRecords.map((r) => (
                      <TableRow key={r.employee.employeeCode}>
                        <TableCell>
                          {r.employee.firstName} {r.employee.lastName}
                        </TableCell>
                        <TableCell>
                          {formatTime(r.checkIn)}
                          {r.place && (
                            <span className={`block max-w-56 text-xs ${r.place.startsWith("Away") ? "text-warning" : "text-neutral-500"}`}>
                              {r.place.replace("Checked in at", "At")}
                              {r.map && (
                                <>
                                  {" · "}
                                  <a href={r.map} target="_blank" rel="noreferrer" className="underline">map</a>
                                </>
                              )}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>{formatTime(r.checkOut)}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {(() => {
                            const h = teamMonth.get(r.employee.id);
                            return h ? (
                              <>
                                {formatHours(h.paid)} <span className="text-neutral-500">of {formatHours(h.target)}</span>
                                {h.remaining > 0 && <span className="block text-xs text-neutral-500">{formatHours(h.remaining)} to go</span>}
                              </>
                            ) : "—";
                          })()}
                        </TableCell>
                        <TableCell>
                          <Badge variant={r.status === "PRESENT" || r.status === "WFH" ? "default" : "secondary"}>{STATUS[r.status] ?? humanize(r.status)}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            {(session.role === "ADMIN" || session.role === "HR") && (
              <Card>
                <CardHeader>
                  <CardTitle>Correct a check-in or check-out</CardTitle>
                </CardHeader>
                <CardContent>
                  <CorrectAttendanceForm
                    people={teamRecords.map((r) => ({ id: r.employee.id, name: `${r.employee.firstName} ${r.employee.lastName}` }))}
                    today={today.toISOString().slice(0, 10)}
                  />
                </CardContent>
              </Card>
            )}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
