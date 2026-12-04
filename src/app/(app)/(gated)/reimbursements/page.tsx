import { FileLink } from "@/components/viewer/file-link";
import { decideClaim, submitClaim, withdrawClaim } from "@/app/actions/workplace";
import { ActionForm } from "@/components/agency/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireModule } from "@/lib/access";
import { CLAIM_CATEGORIES } from "@/lib/claims";
import { dateOnly, formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { canRunPayroll } from "@/lib/payroll-data";
import { workClients } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

const select = { id: true, employeeId: true, category: true, amount: true, spentOn: true, description: true, status: true, decisionNote: true, receiptName: true, receiptMime: true, employee: true, client: { select: { name: true } } } as const;

export default async function ReimbursementsPage() {
  const session = await requireModule("reimbursements");
  const approver = canRunPayroll(session.role);
  const [mine, pending, awaitingPay, clients] = await Promise.all([
    prisma.reimbursement.findMany({ where: { employeeId: session.employeeId }, select, orderBy: { createdAt: "desc" }, take: 50 }),
    approver ? prisma.reimbursement.findMany({ where: { status: "PENDING" }, select, orderBy: { createdAt: "asc" } }) : [],
    approver ? prisma.reimbursement.aggregate({ where: { status: "APPROVED" }, _sum: { amount: true }, _count: true }) : null,
    workClients(session, { billing: true }),
  ]);

  const line = (c: (typeof mine)[number]) => (
    <div className="min-w-0">
      <p className="font-semibold">{rupees(c.amount)} · {humanize(c.category)}</p>
      <p className="text-xs text-neutral-500">{formatDate(c.spentOn)}{c.client && ` · ${c.client.name}`}</p>
      <p className="break-words text-neutral-700">{c.description}</p>
      {c.receiptName && <FileLink href={`/api/receipts/${c.id}`} mime={c.receiptMime} name={c.receiptName} className="text-xs font-semibold text-primary hover:underline">View receipt</FileLink>}
      {c.decisionNote && <p className="text-xs text-neutral-500">Note: {c.decisionNote}</p>}
    </div>
  );

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Reimbursements</h1>
        <p className="text-sm text-neutral-500">Approved claims are paid with your next salary.</p>
      </div>
      {approver && (
        <Card>
          <CardHeader><CardTitle>Waiting for approval ({pending.length})</CardTitle></CardHeader>
          <CardContent>
            {awaitingPay && awaitingPay._count > 0 && <p className="mb-2 text-sm text-neutral-500">{rupees(awaitingPay._sum.amount ?? 0)} approved and not yet paid.</p>}
            {pending.length === 0 && <p className="text-sm text-neutral-500">Nothing to approve.</p>}
            <ul className="divide-y text-sm">
              {pending.map((c) => (
                <li key={c.id} className="space-y-2 py-3">
                  <p className="text-xs font-semibold text-primary">{c.employee.firstName} {c.employee.lastName}</p>
                  {line(c)}
                  {c.employeeId === session.employeeId && session.role !== "ADMIN" ? (
                    <p className="text-xs text-neutral-500">Someone else has to approve your own claim.</p>
                  ) : (
                    <form action={decideClaim.bind(null, c.id)} className="flex flex-wrap gap-2">
                      <Input name="note" placeholder="Note (optional)" aria-label="Note" className="max-w-xs" />
                      <Button type="submit" name="decision" value="approve">Approve</Button>
                      <Button type="submit" name="decision" value="reject" variant="destructive">Reject</Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader><CardTitle>New claim</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={submitClaim} submit="Send for approval" resetKey={mine.length} fields={[
            { name: "category", label: "Type", type: "select", options: CLAIM_CATEGORIES.map((c) => [c, humanize(c)]) },
            { name: "amount", label: "Amount (₹)", type: "number", required: true },
            { name: "spentOn", label: "Spent on", type: "date", required: true, defaultValue: dateOnly().toISOString().slice(0, 10) },
            { name: "clientId", label: "For a client (optional)", type: "select", options: [["", "No client"], ...clients.map((c) => [c.id, c.label] as [string, string])] },
            { name: "description", label: "What was it for?", required: true, wide: true },
            { name: "receipt", label: "Bill or receipt (PDF or photo)", type: "file", required: true, accept: ".pdf,.png,.jpg,.jpeg", wide: true },
          ]} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>My claims</CardTitle></CardHeader>
        <CardContent>
          {mine.length === 0 && <p className="text-sm text-neutral-500">No claims yet.</p>}
          <ul className="divide-y text-sm">
            {mine.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                {line(c)}
                <div className="flex items-center gap-2">
                  <Badge variant={c.status === "REJECTED" ? "destructive" : c.status === "PENDING" ? "secondary" : "default"}>{humanize(c.status)}</Badge>
                  {c.status === "PENDING" && <form action={withdrawClaim.bind(null, c.id)}><Button type="submit" size="xs" variant="ghost">Withdraw</Button></form>}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
