import { createVendorRequest, nudgeVendorRequest, withdrawVendorRequest } from "@/app/actions/finance";
import { ActionForm } from "@/components/agency/action-form";
import { VendorActions } from "@/components/finance/row-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileLink } from "@/components/viewer/file-link";
import { requireModule } from "@/lib/access";
import { dateOnly, formatDate } from "@/lib/date";
import { isFinance, MODE_LABEL, VENDOR_STATUS } from "@/lib/finance";
import { rupees } from "@/lib/payroll";
import { workClients } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";

const select = {
  id: true, kind: true, vendorName: true, amount: true, dueDate: true, purpose: true, payDetails: true, audience: true, status: true, fileName: true, mimeType: true,
  requestedById: true, decisionNote: true, paidAt: true, paidMode: true, paidReference: true, lastNudgeAt: true,
  requestedBy: { select: { firstName: true, lastName: true } }, decidedBy: { select: { firstName: true } }, client: { select: { name: true } },
} as const;

const TO: Record<string, string> = { ACCOUNTANT: "Accountant", CEO: "CEO", BOTH: "Accountant and CEO" };

export default async function PaymentsPage() {
  const session = await requireModule("payments");
  const finance = isFinance(session);
  const today = dateOnly();
  const scope = finance ? {} : { requestedById: session.employeeId };
  const [open, closed, clients] = await Promise.all([
    prisma.vendorRequest.findMany({ where: { ...scope, status: { in: ["PENDING", "APPROVED"] } }, select, orderBy: { dueDate: "asc" } }),
    prisma.vendorRequest.findMany({ where: { ...scope, status: { in: ["PAID", "REJECTED", "DONE"] } }, select, orderBy: { createdAt: "desc" }, take: 30 }),
    workClients(session, { billing: true }),
  ]);
  const total = open.reduce((s, r) => s + (r.kind === "PAYMENT" ? (r.amount ?? 0) : 0), 0);
  const nudgeable = (at: Date | null) => !at || at.getTime() < new Date().getTime() - 12 * 3600_000;

  const card = (r: (typeof open)[number]) => {
    const mine = r.requestedById === session.employeeId;
    const live = r.status === "PENDING" || r.status === "APPROVED";
    return (
      <Card key={r.id}>
        <CardContent className="space-y-2 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-semibold break-words">{r.vendorName}{r.amount ? ` · ${rupees(r.amount)}` : ""}</p>
            <Badge variant={r.status === "REJECTED" ? "destructive" : r.status === "PENDING" ? "secondary" : "default"}>{VENDOR_STATUS[r.status]}</Badge>
          </div>
          <p className="text-xs text-neutral-500">
            {r.kind === "PAYMENT" ? "Payment" : "Reminder"} · <span className={live && r.dueDate < today ? "font-semibold text-destructive" : undefined}>due {formatDate(r.dueDate)}</span>
            {" · "}from {r.requestedBy.firstName} {r.requestedBy.lastName} to {TO[r.audience]}{r.client && ` · ${r.client.name}`}
          </p>
          <p className="break-words whitespace-pre-wrap">{r.purpose}</p>
          {r.payDetails && <p className="break-words whitespace-pre-wrap text-neutral-600">Pay to: {r.payDetails}</p>}
          {r.fileName && <FileLink href={`/api/vendor-bills/${r.id}`} mime={r.mimeType} name={r.fileName} className="block font-semibold text-primary hover:underline">View bill</FileLink>}
          {r.paidAt && <p className="text-success">Paid {formatDate(r.paidAt)} by {MODE_LABEL[r.paidMode ?? ""]}{r.paidReference && ` (${r.paidReference})`}</p>}
          {r.decisionNote && <p className="text-neutral-600">{r.decidedBy?.firstName}: {r.decisionNote}</p>}
          {live && mine && (
            <div className="flex flex-wrap gap-2">
              <form action={nudgeVendorRequest.bind(null, r.id)}><Button type="submit" size="sm" variant="outline" disabled={!nudgeable(r.lastNudgeAt)}>{nudgeable(r.lastNudgeAt) ? "Send a reminder" : "Reminder sent"}</Button></form>
              {r.status === "PENDING" && <form action={withdrawVendorRequest.bind(null, r.id)}><Button type="submit" size="sm" variant="ghost">Withdraw</Button></form>}
            </div>
          )}
          {live && finance && (!mine || session.role === "ADMIN") && <VendorActions id={r.id} kind={r.kind} status={r.status} today={today.toISOString().slice(0, 10)} />}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Vendor payments</h1>
        <p className="text-sm text-neutral-500">Ask the accountant or CEO to pay a vendor, or to be reminded about one.</p>
      </div>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{finance ? "To deal with" : "My open requests"} <span className="text-neutral-400">({open.length})</span>{total > 0 && <span className="ml-2 text-sm font-normal text-neutral-500">{rupees(total)} to pay</span>}</h2>
        {open.length === 0 ? <p className="text-sm text-neutral-500">Nothing waiting.</p> : open.map(card)}
      </section>
      <Card>
        <CardHeader><CardTitle>New request</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={createVendorRequest} submit="Send request" resetKey={open.length} fields={[
            { name: "kind", label: "What do you need?", type: "select", options: [["PAYMENT", "A payment made"], ["REMINDER", "A reminder only"]] },
            { name: "audience", label: "Send to", type: "select", options: [["ACCOUNTANT", "Accountant"], ["CEO", "CEO"], ["BOTH", "Both"]] },
            { name: "vendorName", label: "Vendor", required: true },
            { name: "amount", label: "Amount (₹)", type: "number" },
            { name: "dueDate", label: "Needed by", type: "date", required: true, defaultValue: today.toISOString().slice(0, 10) },
            { name: "clientId", label: "For a client (optional)", type: "select", options: [["", "No client"], ...clients.map((c) => [c.id, c.label] as [string, string])] },
            { name: "purpose", label: "What it's for", type: "textarea", required: true },
            { name: "payDetails", label: "How to pay them (UPI or bank details, optional)", wide: true },
            { name: "file", label: "Bill (PDF or photo)", type: "file", accept: ".pdf,.png,.jpg,.jpeg", wide: true },
          ]} />
        </CardContent>
      </Card>
      {closed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Recently closed</h2>
          {closed.map(card)}
        </section>
      )}
    </div>
  );
}
