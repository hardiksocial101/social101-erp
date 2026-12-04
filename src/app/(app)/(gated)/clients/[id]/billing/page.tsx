import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addInvoice, addPayment, addPortalUser, importLedger, removeInvoice, removePayment, proposeRetainer, resetPortalPassword, saveBillingDetails, setPortalUserActive } from "@/app/actions/billing";
import { ActionForm } from "@/components/agency/action-form";
import { ClientHeader } from "@/components/agency/client-header";
import { PendingRetainer } from "@/components/finance/retainers";
import { LedgerTable } from "@/components/portal/ledger-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { invoiceState } from "@/lib/billing";
import { clientAccess } from "@/lib/client-access";
import { dateOnly, formatDate, formatDateTime } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import { pendingRetainers } from "@/lib/retainers";

export default async function BillingPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireModule("finance");
  const { id } = await params;
  const a = await clientAccess(session, id, { billing: true });
  if (!a) notFound();
  const admin = session.role === "ADMIN";
  const [pending, history, invoices, ledger, users] = await Promise.all([
    pendingRetainers(id),
    prisma.retainerRequest.findMany({ where: { clientId: id, status: { in: ["APPROVED", "REJECTED"] } }, include: { requestedBy: true, decidedBy: true }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.clientInvoice.findMany({ where: { clientId: id }, select: { id: true, number: true, date: true, dueDate: true, amount: true, fileName: true, tallyId: true, awaitingReview: true, payments: true }, orderBy: { date: "desc" } }),
    prisma.ledgerEntry.findMany({ where: { clientId: id }, orderBy: [{ date: "asc" }, { position: "asc" }] }),
    prisma.clientUser.findMany({ where: { clientId: id }, select: { id: true, name: true, email: true, active: true, lastSignInAt: true }, orderBy: { name: "asc" } }),
  ]);
  const today = dateOnly();
  const iso = today.toISOString().slice(0, 10);
  const rows = invoices.map((i) => {
    const paid = i.payments.reduce((t, p) => t + p.amount, 0);
    return { ...i, paid, state: invoiceState(i.amount, paid, i.dueDate, today) };
  });
  const open = rows.filter((i) => i.state !== "Paid");
  // Receipts for invoices that follow Tally are recorded there.
  const payable = open.filter((i) => !i.tallyId);

  return (
    <div className="max-w-4xl space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/billing" />
      <p className="text-sm text-neutral-500">Outstanding: <strong className="text-foreground">{rupees(open.reduce((t, i) => t + i.amount - i.paid, 0))}</strong>. The client sees these invoices, payments and the ledger in their portal.</p>

      <Card>
        <CardHeader><CardTitle>Monthly retainer</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-2xl font-semibold tabular-nums">{a.client.monthlyFee ? rupees(a.client.monthlyFee) : "Not set"}</p>
          {pending.map((r) => (
            <div key={r.id} className="rounded-xl border border-primary/40 bg-accent p-3">
              <PendingRetainer request={r} admin={admin} mine={r.requestedById === session.employeeId} />
            </div>
          ))}
          <ActionForm action={proposeRetainer.bind(null, id)} submit={admin ? "Set retainer" : "Send for approval"} resetKey={`${history.length}-${pending[0]?.id ?? ""}`} fields={[
            { name: "amount", label: "New monthly retainer (₹, 0 for none)", type: "number", required: true },
            { name: "note", label: "Why it's changing (optional)" },
          ]} />
          {history.length > 0 && (
            <ul className="divide-y border-t text-xs text-neutral-600">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="min-w-0 break-words">{rupees(h.previous)} → <strong>{rupees(h.amount)}</strong>{h.note && ` · ${h.note}`}{h.decisionNote && ` · ${h.decisionNote}`}</span>
                  <span>{h.status === "APPROVED" ? "Approved" : "Declined"} by {h.decidedBy?.firstName ?? "—"}, {formatDate(h.decidedAt ?? h.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Billing details</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={saveBillingDetails.bind(null, id)} submit="Save details" fields={[
            { name: "legalName", label: "Legal name", defaultValue: a.client.legalName ?? "" },
            { name: "gstin", label: "GSTIN", defaultValue: a.client.gstin ?? "" },
            { name: "billingEmail", label: "Billing email", type: "email", defaultValue: a.client.billingEmail ?? "" },
            { name: "billingAddress", label: "Billing address", type: "textarea", defaultValue: a.client.billingAddress ?? "" },
            { name: "billingTerms", label: "Payment terms", defaultValue: a.client.billingTerms ?? "", wide: true },
          ]} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Invoices and payments</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <ul className="divide-y">
            {rows.map((i) => (
              <li key={i.id} className="space-y-1 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-semibold">
                    {i.number} · {rupees(i.amount)}
                    {i.tallyId && <Badge variant="outline" className="ml-2">Tally</Badge>}
                    {i.awaitingReview && <Link href="/tally" className="ml-2 text-xs font-semibold text-destructive hover:underline">Hidden from client: review</Link>}
                    {i.fileName && <FileLink href={`/api/invoices/${i.id}`} mime="application/pdf" name={i.fileName} className="ml-2 text-xs text-primary hover:underline">PDF</FileLink>}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-neutral-500">{formatDate(i.date)} · due {formatDate(i.dueDate)}</span>
                    <Badge variant={i.state === "Overdue" ? "destructive" : "secondary"}>{i.state}</Badge>
                    {i.payments.length === 0 && !i.tallyId && (
                      <form action={removeInvoice.bind(null, id, i.id)}><Button type="submit" size="xs" variant="ghost">Delete</Button></form>
                    )}
                  </span>
                </div>
                {i.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 pl-4 text-xs text-neutral-600">
                    <span>Paid {rupees(p.amount)} on {formatDate(p.date)}{p.reference && ` · ${p.reference}`}</span>
                    {!p.tallyId && <form action={removePayment.bind(null, id, p.id)}><Button type="submit" size="xs" variant="ghost">Remove</Button></form>}
                  </div>
                ))}
              </li>
            ))}
          </ul>
          {rows.length === 0 && <p className="text-sm text-neutral-500">No invoices yet.</p>}
          {payable.length > 0 && (
            <div className="border-t pt-4">
              <p className="mb-3 text-sm font-semibold">Record a payment</p>
              <ActionForm action={addPayment.bind(null, id)} submit="Record payment" resetKey={rows.reduce((t, i) => t + i.payments.length, 0)} fields={[{ name: "invoiceId", label: "Invoice", type: "select", options: payable.map((i) => [i.id, `${i.number} (${rupees(i.amount - i.paid)} due)`]) }, { name: "date", label: "Paid on", type: "date", required: true, defaultValue: iso }, { name: "amount", label: "Amount (₹)", type: "number", required: true }, { name: "reference", label: "Reference" }]} />
            </div>
          )}
          <details className="border-t pt-4">
            <summary className="cursor-pointer text-sm font-semibold text-primary">Add an invoice</summary>
            <div className="mt-3">
              <ActionForm action={addInvoice.bind(null, id)} submit="Add invoice" resetKey={rows.length} fields={[{ name: "number", label: "Invoice number", required: true }, { name: "amount", label: "Amount incl. tax (₹)", type: "number", required: true }, { name: "date", label: "Invoice date", type: "date", required: true, defaultValue: iso }, { name: "dueDate", label: "Due date", type: "date", required: true }, { name: "periodStart", label: "Work covered from", type: "date", required: true }, { name: "periodEnd", label: "Work covered to", type: "date", required: true }, { name: "note", label: "Note", wide: true }, { name: "file", label: "Invoice PDF", type: "file", accept: ".pdf", wide: true }]} />
            </div>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Tally ledger</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {ledger.length > 0 ? <LedgerTable rows={ledger} /> : <p className="text-sm text-neutral-500">Nothing imported yet.</p>}
          <p className="text-xs text-neutral-500">{a.client.tallyLedger ? <>Linked to “{a.client.tallyLedger}” and filled by <Link href="/tally" className="font-semibold text-primary hover:underline">Tally sync</Link>. A spreadsheet import replaces it until the next sync.</> : <>Link this client under <Link href="/tally" className="font-semibold text-primary hover:underline">Tally sync</Link> to fill this automatically, or export the ledger from Tally, save it as CSV and import it here. Each import replaces the previous one.</>}</p>
          <ActionForm action={importLedger.bind(null, id)} submit="Import ledger" resetKey={ledger[0]?.id} fields={[{ name: "file", label: "Ledger CSV", type: "file", required: true, accept: ".csv", wide: true }]} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Client portal accounts</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-neutral-500">Clients sign in at <span className="font-mono">/portal</span> on this site. This is separate from staff sign-in.</p>
          <ul className="divide-y">
            {users.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{u.name} {!u.active && <Badge variant="destructive">Switched off</Badge>}</p>
                  <p className="text-xs text-neutral-500">{u.email} · {u.lastSignInAt ? `last signed in ${formatDateTime(u.lastSignInAt)}` : "never signed in"}</p>
                </div>
                <form action={setPortalUserActive.bind(null, id, u.id, !u.active)}><Button type="submit" size="xs" variant="outline">{u.active ? "Switch off" : "Switch on"}</Button></form>
              </li>
            ))}
          </ul>
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-primary">Create an account</summary>
            <div className="mt-3"><ActionForm action={addPortalUser.bind(null, id)} submit="Create account" resetKey={users.length} fields={[{ name: "name", label: "Name", required: true }, { name: "email", label: "Email", type: "email", required: true }, { name: "password", label: "First password (10+ characters)", type: "password", required: true, wide: true }]} /></div>
          </details>
          {users.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-primary">Reset a password</summary>
              <div className="mt-3"><ActionForm action={resetPortalPassword.bind(null, id)} submit="Reset password" fields={[{ name: "userId", label: "Account", type: "select", options: users.map((u) => [u.id, u.email]) }, { name: "password", label: "New password", type: "password", required: true }]} /></div>
            </details>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
