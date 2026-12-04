import type { Metadata } from "next";
import Link from "next/link";
import { portalLogout } from "@/app/actions/portal";
import { Logo } from "@/components/brand/logo";
import { LedgerTable } from "@/components/portal/ledger-table";
import { ClientSupportForm, RatingForm } from "@/components/portal/voice-forms";
import { ratingFieldsFor } from "@/lib/ratings";
import { humanize } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AREA_LABEL } from "@/lib/agency";
import { invoiceState } from "@/lib/billing";
import { dateOnly, formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { requireClientUser } from "@/lib/portal-session";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Client portal · Social101", robots: { index: false } };

export default async function PortalPage() {
  const user = await requireClientUser();
  // Every query is limited to the signed-in account's own client.
  const clientId = user.clientId;
  const [tickets, services] = await Promise.all([
    prisma.ticket.findMany({ where: { clientId }, select: { id: true, subject: true, status: true }, orderBy: { updatedAt: "desc" }, take: 20 }),
    prisma.clientService.findMany({ where: { clientId }, select: { service: true } }),
  ]);
  const [invoices, ledger] = await Promise.all([
    prisma.clientInvoice.findMany({
      where: { clientId, awaitingReview: false },
      select: { id: true, number: true, date: true, dueDate: true, amount: true, payments: true },
      orderBy: { date: "desc" },
    }),
    prisma.ledgerEntry.findMany({ where: { clientId }, orderBy: [{ date: "asc" }, { position: "asc" }] }),
  ]);
  const reports = await prisma.clientReport.findMany({ where: { clientId, status: "SHARED" }, select: { id: true, cadence: true, area: true, periodStart: true }, orderBy: { periodStart: "desc" }, take: 12 });
  const today = dateOnly();
  const rows = invoices.map((i) => {
    const paid = i.payments.reduce((t, p) => t + p.amount, 0);
    return { ...i, paid, state: invoiceState(i.amount, paid, i.dueDate, today) };
  });
  const billed = rows.reduce((t, i) => t + i.amount, 0);
  const paid = rows.reduce((t, i) => t + i.paid, 0);
  const payments = rows.flatMap((i) => i.payments.map((p) => ({ ...p, number: i.number }))).sort((a, b) => b.date.getTime() - a.date.getTime());

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <div className="flex items-center gap-2 text-sm">
          <Link href="/portal/password" className="text-neutral-500 hover:underline">Password</Link>
          <form action={portalLogout}><Button type="submit" variant="outline" size="sm">Sign out</Button></form>
        </div>
      </header>
      <div>
        <p className="eyebrow">Client portal</p>
        <h1 className="page-title mt-1">{user.client.name}</h1>
        <p className="text-sm text-neutral-500">Signed in as {user.name}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[["Invoiced", billed], ["Paid", paid], ["Outstanding", billed - paid]].map(([label, value]) => (
          <Card key={label}><CardContent><p className="text-sm text-neutral-500">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{rupees(Number(value))}</p></CardContent></Card>
        ))}
      </div>

      {reports.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Reports</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {reports.map((r) => (
                <li key={r.id} className="py-2">
                  <Link href={`/portal/reports/${r.id}`} className="font-semibold hover:underline">{humanize(r.cadence)} {AREA_LABEL[r.area].toLowerCase()} report</Link>
                  <span className="text-neutral-500"> · from {formatDate(r.periodStart)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Invoices</CardTitle></CardHeader>
        <CardContent>
          {rows.length === 0 ? <p className="text-sm text-neutral-500">No invoices yet.</p> : (
            <ul className="divide-y">
              {rows.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <Link href={`/portal/invoices/${i.id}`} className="font-semibold hover:underline">Invoice {i.number}</Link>
                    <p className="text-xs text-neutral-500">{formatDate(i.date)} · due {formatDate(i.dueDate)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-medium tabular-nums">{rupees(i.amount)}</span>
                    <Badge variant={i.state === "Overdue" ? "destructive" : i.state === "Paid" ? "secondary" : "default"}>{i.state}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Past payments</CardTitle></CardHeader>
        <CardContent>
          {payments.length === 0 ? <p className="text-sm text-neutral-500">No payments recorded yet.</p> : (
            <ul className="divide-y text-sm">
              {payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2">
                  <span>{formatDate(p.date)} · invoice {p.number}{p.reference && ` · ${p.reference}`}</span>
                  <span className="font-medium tabular-nums">{rupees(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>How was last week?</CardTitle></CardHeader>
        <CardContent><RatingForm token={null} fields={ratingFieldsFor(services.map((s) => s.service)).map(({ key, label }) => ({ key, label }))} /></CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Support and complaints</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {tickets.length > 0 && (
            <ul className="divide-y text-sm">
              {tickets.map((t) => (
                <li key={t.id} className="flex justify-between gap-3 py-2">
                  <Link href={`/portal/support/${t.id}`} className="font-medium hover:underline">{t.subject}</Link>
                  <span className="text-neutral-500">{humanize(t.status)}</span>
                </li>
              ))}
            </ul>
          )}
          <ClientSupportForm key={tickets.length} token={null} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Ledger</CardTitle></CardHeader>
        <CardContent>{ledger.length ? <LedgerTable rows={ledger} /> : <p className="text-sm text-neutral-500">Your ledger hasn&apos;t been shared yet.</p>}</CardContent>
      </Card>
    </div>
  );
}
