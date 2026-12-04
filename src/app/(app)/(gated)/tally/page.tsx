import Link from "next/link";
import { discardInvoice, publishAllNew, publishInvoice, revokeTallyKey, saveTallySettings, uploadTally } from "@/app/actions/tally";
import { ActionForm } from "@/components/agency/action-form";
import { LedgerLinks, TallyKey } from "@/components/finance/tally";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireModule } from "@/lib/access";
import { formatDate, formatDateTime } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { syncRange } from "@/lib/tally-sync";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function TallyPage() {
  const session = await requireModule("finance");
  const admin = session.role === "ADMIN";
  const [settings, range, waiting, total, clients] = await Promise.all([
    getSettings(),
    syncRange(),
    prisma.clientInvoice.findMany({ where: { awaitingReview: true }, select: { id: true, number: true, date: true, dueDate: true, amount: true, tallyNote: true, clientId: true, client: { select: { name: true } } }, orderBy: [{ date: "desc" }, { number: "asc" }], take: 100 }),
    prisma.clientInvoice.count({ where: { awaitingReview: true } }),
    prisma.client.findMany({ where: { OR: [{ status: { not: "CHURNED" } }, { tallyLedger: { not: null } }] }, select: { id: true, name: true, tallyLedger: true }, orderBy: { name: "asc" } }),
  ]);
  const names = JSON.parse(settings.tallyLedgers || "[]") as string[];
  const fresh = waiting.some((i) => i.tallyNote === "New from Tally");

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Tally sync</h1>
        <p className="text-sm text-neutral-500">Ledgers reach the client portal as soon as they arrive. Invoices wait here until you show them.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Last sync</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p className="font-semibold">{settings.tallySyncedAt ? formatDateTime(settings.tallySyncedAt) : "Nothing has come in yet."}</p>
          {settings.tallySyncNote && <p className="break-words text-neutral-600">{settings.tallySyncNote}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Invoices to review ({total})</CardTitle>
          {fresh && <form action={publishAllNew}><Button type="submit" size="sm" variant="outline">Show all new ones to clients</Button></form>}
        </CardHeader>
        <CardContent>
          {waiting.length === 0 ? <p className="text-sm text-neutral-500">Nothing waiting.</p> : (
            <ul className="divide-y text-sm">
              {waiting.map((i) => (
                <li key={i.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 break-words">
                      <Link href={`/clients/${i.clientId}/billing`} className="font-semibold hover:underline">{i.client.name}</Link>
                      {" · "}{i.number} · <span className="font-semibold tabular-nums">{rupees(i.amount)}</span>
                    </p>
                    <Badge variant={i.tallyNote === "New from Tally" ? "secondary" : "destructive"}>{i.tallyNote ?? "Waiting"}</Badge>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <form action={publishInvoice.bind(null, i.id)} className="flex flex-wrap items-end gap-2">
                      <label className="grid gap-1 text-xs text-neutral-500">Invoiced {formatDate(i.date)}, due<Input type="date" name="dueDate" defaultValue={iso(i.dueDate)} className="w-44" /></label>
                      <Button type="submit">{i.tallyNote === "No longer in Tally" ? "Keep and show" : "Show to client"}</Button>
                    </form>
                    {i.tallyNote === "No longer in Tally" && <form action={discardInvoice.bind(null, i.id)}><Button type="submit" variant="destructive">Delete here too</Button></form>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {total > waiting.length && <p className="pt-2 text-xs text-neutral-500">Showing the latest {waiting.length}.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Which ledger is each client?</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-neutral-500">Type the ledger name exactly as in Tally. {names.length ? "Start typing to pick from the names Tally has sent." : "Names are suggested after the first sync or upload."}</p>
          <LedgerLinks key={clients.map((c) => c.tallyLedger).join("|")} clients={clients.map((c) => ({ id: c.id, name: c.name, ledger: c.tallyLedger ?? "" }))} names={names} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Upload from Tally</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-neutral-500">In TallyPrime open the Day Book, set the period, press Alt+E, and export it as XML. Uploading the same period again updates it.</p>
          <ActionForm action={uploadTally} submit="Import" resetKey={settings.tallySyncedAt?.getTime() ?? 0} fields={[{ name: "file", label: "Tally XML file (up to 4 MB)", type: "file", accept: ".xml", required: true, wide: true }]} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Automatic connector</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ol className="list-decimal space-y-1 pl-5">
            <li>On the server where TallyPrime runs, turn on its HTTP server (port 9000) and keep the company open. Never open that port to the internet.</li>
            <li><a href="/api/tally/connector" className="font-semibold text-primary hover:underline">Download the connector script</a> into a folder there.</li>
            <li>{admin ? "Create a key below" : "Ask an admin for a connector key"} and save it in that folder as social101-key.txt.</li>
            <li>In PowerShell, in that folder, run <span className="font-mono text-xs break-all">powershell -ExecutionPolicy Bypass -File .\social101-tally.ps1</span>. If it works, run it again with <span className="font-mono text-xs">-Install</span> to repeat every hour.</li>
          </ol>
          {admin && (
            <div className="space-y-2 border-t pt-4">
              <p className="text-neutral-500">{settings.tallyKeyAt ? `A key was created on ${formatDateTime(settings.tallyKeyAt)}.` : "No key yet."}</p>
              <TallyKey exists={Boolean(settings.tallyKeyHash)} />
              {settings.tallyKeyHash && <form action={revokeTallyKey}><Button type="submit" size="sm" variant="ghost">Switch the connector off</Button></form>}
            </div>
          )}
          <div className="border-t pt-4">
            <ActionForm action={saveTallySettings} submit="Save" fields={[
              { name: "company", label: "Company name in Tally (if more than one is open)", defaultValue: settings.tallyCompany ?? "" },
              { name: "from", label: `Sync from (now ${formatDate(range.from)})`, type: "date", defaultValue: settings.tallyFrom ? iso(settings.tallyFrom) : "" },
            ]} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
