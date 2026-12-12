import { WfhCancel, WfhDecision, WfhForm } from "@/components/wfh/wfh-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { leaveBetween, shortRange } from "@/lib/availability";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

const statusVariant = { PENDING: "secondary", APPROVED: "default", REJECTED: "destructive", CANCELLED: "secondary" } as const;
const who = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

export default async function WfhPage() {
  const session = await verifySession();
  const today = dateOnly();
  const canApprove = session.role === "ADMIN" || session.role === "HR" || session.role === "MANAGER";
  const recordsForOthers = session.role === "ADMIN" || session.role === "HR";
  // A manager sees the people who report to them; HR and admins see everyone.
  const scope = session.role === "MANAGER" ? { employee: { managerId: session.employeeId } } : {};
  const person = { select: { firstName: true, lastName: true } } as const;

  const [mine, pending, upcoming, people] = await Promise.all([
    prisma.wfhRequest.findMany({ where: { employeeId: session.employeeId }, orderBy: { createdAt: "desc" }, take: 30 }),
    canApprove ? prisma.wfhRequest.findMany({ where: { status: "PENDING", ...scope, ...(session.role === "ADMIN" ? {} : { employeeId: { not: session.employeeId } }) }, include: { employee: person }, orderBy: { createdAt: "asc" } }) : [],
    canApprove ? prisma.wfhRequest.findMany({ where: { status: "APPROVED", endDate: { gte: today }, ...scope }, include: { employee: person }, orderBy: { startDate: "asc" }, take: 60 }) : [],
    recordsForOthers ? prisma.employee.findMany({ where: { status: { not: "EXITED" } }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" } }) : [],
  ]);

  // For each request waiting: how much work from home that person already has that month, and who else is away then.
  const context = new Map<string, string[]>();
  for (const r of pending) {
    const monthStart = new Date(Date.UTC(r.startDate.getUTCFullYear(), r.startDate.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(r.startDate.getUTCFullYear(), r.startDate.getUTCMonth() + 1, 0));
    const [used, away] = await Promise.all([
      prisma.wfhRequest.aggregate({ _sum: { days: true }, where: { employeeId: r.employeeId, status: "APPROVED", startDate: { gte: monthStart, lte: monthEnd } } }),
      leaveBetween(r.startDate, r.endDate),
    ]);
    const month = monthStart.toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
    const notes = [`${used._sum.days ?? 0} work-from-home ${used._sum.days === 1 ? "day" : "days"} already approved in ${month}`];
    if (away.length) notes.push(`On leave then: ${away.map((l) => `${l.employee.firstName} (${shortRange(l.startDate, l.endDate)})`).join(", ")}`);
    context.set(r.id, notes);
  }
  const range = (r: { startDate: Date; endDate: Date; days: number }) => `${formatDate(r.startDate)}${r.startDate.getTime() === r.endDate.getTime() ? "" : ` – ${formatDate(r.endDate)}`} (${r.days}d)`;
  const open = (r: { status: string; endDate: Date }) => (r.status === "PENDING" || r.status === "APPROVED") && r.endDate >= today;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Work from home</h1>
        <p className="text-sm text-neutral-500">Ask for days to work from home. It isn&apos;t leave: you work as usual, check in and out in the app, and your hours count. On an approved day, location check-in isn&apos;t asked for.</p>
      </div>

      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">My requests</TabsTrigger>
          {canApprove && <TabsTrigger value="approvals">Approvals ({pending.length})</TabsTrigger>}
        </TabsList>

        <TabsContent value="mine" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr]">
            <Card>
              <CardHeader><CardTitle>Ask to work from home</CardTitle></CardHeader>
              <CardContent><WfhForm today={today.toISOString().slice(0, 10)} /></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>My requests</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>Dates</TableHead><TableHead>Status</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {mine.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-sm">
                          {range(r)}
                          <span className="block text-xs whitespace-normal text-neutral-500">{r.reason}</span>
                          {r.comments && <span className="block text-xs whitespace-normal text-neutral-500">Reply: {r.comments}</span>}
                        </TableCell>
                        <TableCell><Badge variant={statusVariant[r.status as keyof typeof statusVariant]}>{humanize(r.status)}</Badge></TableCell>
                        <TableCell>{open(r) && <WfhCancel requestId={r.id} />}</TableCell>
                      </TableRow>
                    ))}
                    {mine.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-sm text-neutral-500">No requests yet.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {canApprove && (
          <TabsContent value="approvals" className="space-y-6">
            <Card>
              <CardHeader><CardTitle>Waiting for a decision</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>Employee</TableHead><TableHead>Dates</TableHead><TableHead>Reason</TableHead><TableHead>Decide</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {pending.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>{who(r.employee)}</TableCell>
                        <TableCell className="text-sm text-neutral-500">
                          {range(r)}
                          {context.get(r.id)?.map((n, i) => <span key={n} className={`block text-xs whitespace-normal ${i > 0 ? "text-warning" : ""}`}>{n}</span>)}
                        </TableCell>
                        <TableCell className="text-sm whitespace-normal text-neutral-500">{r.reason}</TableCell>
                        <TableCell><WfhDecision requestId={r.id} /></TableCell>
                      </TableRow>
                    ))}
                    {pending.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-sm text-neutral-500">Nothing waiting.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Working from home now and coming up</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>Employee</TableHead><TableHead>Dates</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {upcoming.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>{who(r.employee)}{r.startDate <= today && <Badge className="ml-2">Today</Badge>}</TableCell>
                        <TableCell className="text-sm text-neutral-500">{range(r)}<span className="block text-xs whitespace-normal">{r.reason}</span></TableCell>
                        <TableCell><WfhCancel requestId={r.id} label="Call off" /></TableCell>
                      </TableRow>
                    ))}
                    {upcoming.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-sm text-neutral-500">Nobody has approved work from home coming up.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {recordsForOthers && (
              <Card>
                <CardHeader><CardTitle>Record work from home for someone</CardTitle></CardHeader>
                <CardContent className="max-w-xl">
                  <WfhForm today={today.toISOString().slice(0, 10)} people={people.filter((p) => p.id !== session.employeeId).map((p) => ({ id: p.id, label: who(p) }))} />
                </CardContent>
              </Card>
            )}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
