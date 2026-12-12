import Link from "next/link";
import { TeamForm } from "@/components/agency/client-forms";
import { selectClass } from "@/components/agency/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireModule } from "@/lib/access";
import { CLIENT_ROLES, SERVICE_LABEL, Service } from "@/lib/agency";
import { allocationSheet, fullName, SHORT_ROLE, workload } from "@/lib/allocation";
import { awayNotes } from "@/lib/availability";
import { requireRole } from "@/lib/dal";
import { rupees } from "@/lib/payroll";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { cn, humanize } from "@/lib/utils";

type Search = { view?: string; status?: string; service?: string; person?: string; q?: string; gaps?: string; edit?: string };

export default async function AllocationPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireModule("allocation");
  const session = await requireRole(["ADMIN", "MANAGER"]);
  const fees = session.role === "ADMIN"; // retainers are for admins
  const s = await searchParams;
  const view = s.view === "people" ? "people" : "clients";
  const status = ["ACTIVE", "PAUSED", "CHURNED", "ALL"].includes(s.status ?? "") ? s.status! : "ACTIVE";
  const sheet = await allocationSheet(status, { fees });
  const q = (s.q ?? "").trim().toLowerCase();
  const rows = sheet.filter(
    (c) =>
      (!q || c.name.toLowerCase().includes(q)) &&
      (!s.service || c.services.includes(s.service as Service)) &&
      (!s.gaps || c.gaps.length > 0) &&
      (!s.person || c.leader?.id === s.person || c.accountManager?.id === s.person || CLIENT_ROLES.some((r) => c.team[r].some((e) => e.id === s.person)))
  );
  const people = await workload(sheet);
  const away = await awayNotes();
  const options = await peopleOptions();
  const editing = s.edit ? await prisma.client.findUnique({ where: { id: s.edit }, include: { allocations: true } }) : null;
  const teamPeople = editing
    ? (await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, orderBy: { firstName: "asc" } })).map((e) => ({ id: e.id, name: fullName(e), jobRole: e.jobRole }))
    : [];

  const link = (patch: Partial<Search>) => {
    const next = new URLSearchParams(Object.entries({ ...s, edit: undefined, ...patch }).filter((e): e is [string, string] => Boolean(e[1])));
    return `/allocation${next.size ? `?${next}` : ""}`;
  };
  const tiles = [
    ["Clients shown", String(sheet.length)],
    ...(fees ? [["Monthly retainers", rupees(sheet.reduce((t, c) => t + (c.fee ?? 0), 0))]] : []),
    ["Clients with gaps", String(sheet.filter((c) => c.gaps.length).length)],
    ["Team members with no client", String(people.filter((p) => !p.clients.length).length)],
  ];
  const tab = (on: boolean) => cn("rounded-full border px-3.5 py-1.5 text-xs font-medium", on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent");
  const cell = "border-b px-2.5 py-2 align-top";
  const names = (list: { id: string; firstName: string; lastName: string }[]) =>
    list.map((p) => <span key={p.id} title={`${fullName(p)}${away.has(p.id) ? `, ${away.get(p.id)}` : ""}`} className="block whitespace-nowrap">{p.firstName}{away.has(p.id) && <span className="text-warning"> · away</span>}</span>);
  const gap = <span className="rounded-md bg-[#fbe4e1] px-1.5 py-0.5 text-xs font-semibold text-destructive">Needed</span>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Client allocation</h1>
          <p className="text-sm text-neutral-500">Who is on every client, what&apos;s missing, and how loaded each person is. Admins and managers see this.</p>
        </div>
        {/* A file download, so a plain link rather than page navigation. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <Button variant="outline" nativeButton={false} render={<a href="/api/exports/allocation">Download sheet</a>} />
      </div>

      <div className={cn("grid grid-cols-2 gap-3", fees ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        {tiles.map(([label, value]) => <Card key={label}><CardContent><p className="text-xs font-semibold text-neutral-500 uppercase">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></CardContent></Card>)}
      </div>

      <nav className="flex flex-wrap gap-2">
        <Link href={link({ view: undefined })} className={tab(view === "clients")}>By client</Link>
        <Link href={link({ view: "people" })} className={tab(view === "people")}>By person</Link>
      </nav>

      {editing && (
        <Card id="edit" className="ring-primary">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Change the team: {editing.name}</CardTitle>
            <Link href={link({})} className="text-sm font-semibold text-primary hover:underline">Close</Link>
          </CardHeader>
          <CardContent>
            <TeamForm key={editing.id} clientId={editing.id} people={teamPeople} leaderId={editing.teamLeaderId ?? ""} allocated={editing.allocations} canSetLeader />
            <p className="mt-3 text-xs text-neutral-500">The account manager and services are changed on the <Link href={`/clients/${editing.id}`} className="font-semibold text-primary hover:underline">client&apos;s page</Link>.</p>
          </CardContent>
        </Card>
      )}

      {view === "clients" ? (
        <>
          <form key={link({})} className="flex flex-wrap gap-2">
            <Input name="q" defaultValue={s.q ?? ""} placeholder="Client name" aria-label="Client name" className="w-full sm:w-52" />
            <select name="status" defaultValue={status} aria-label="Status" className={cn(selectClass, "w-36")}><option value="ACTIVE">Active</option><option value="PAUSED">Paused</option><option value="CHURNED">Churned</option><option value="ALL">All</option></select>
            <select name="service" defaultValue={s.service ?? ""} aria-label="Service" className={cn(selectClass, "w-40")}><option value="">Any service</option>{Service.map((x) => <option key={x} value={x}>{SERVICE_LABEL[x]}</option>)}</select>
            <select name="person" defaultValue={s.person ?? ""} aria-label="Person" className={cn(selectClass, "w-56")}><option value="">Anyone</option>{options.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
            <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="gaps" value="1" defaultChecked={Boolean(s.gaps)} className="size-4 accent-[#c4531a]" />Only with gaps</label>
            <Button type="submit" variant="outline">Filter</Button>
          </form>
          {rows.length === 0 ? <p className="text-sm text-neutral-500">No clients match.</p> : (
            <div className="relative max-h-[70vh] overflow-auto rounded-2xl border bg-card">
              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr className="text-left text-xs text-neutral-500">
                    {["Client", "Team leader", "Account manager", ...CLIENT_ROLES.map((r) => SHORT_ROLE[r]), ...(fees ? ["Monthly fee"] : []), "Delivered", ""].map((h, i) => (
                      <th key={h || "edit"} className={cn("sticky top-0 border-b bg-card px-2.5 py-2 font-semibold whitespace-nowrap", i === 0 ? "left-0 z-20" : "z-10")}>{h || <span className="sr-only">Edit</span>}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <th scope="row" className={cn(cell, "sticky left-0 z-10 min-w-44 max-w-56 bg-card text-left font-normal")}>
                        <Link href={`/clients/${c.id}`} className="font-semibold break-words hover:underline">{c.name}</Link>
                        {c.status !== "ACTIVE" && <Badge variant="secondary" className="ml-1">{humanize(c.status)}</Badge>}
                        <span className="block text-xs text-neutral-500">{c.services.map((x) => SERVICE_LABEL[x]).join(", ") || <span className="text-destructive">No services set</span>}</span>
                      </th>
                      <td className={cell}>{c.leader ? names([c.leader]) : gap}</td>
                      <td className={cell}>{c.accountManager ? names([c.accountManager]) : <span className="text-neutral-400">—</span>}</td>
                      {CLIENT_ROLES.map((r) => <td key={r} className={cell}>{c.team[r].length ? names(c.team[r]) : c.needed.has(r) ? gap : <span className="text-neutral-400">—</span>}</td>)}
                      {fees && <td className={cn(cell, "whitespace-nowrap tabular-nums")}>{c.fee ? rupees(c.fee) : <span className="text-neutral-400">—</span>}</td>}
                      <td className={cn(cell, "whitespace-nowrap tabular-nums")}>{c.promised ? `${c.delivered} of ${c.promised}` : <span className="text-neutral-400">—</span>}</td>
                      <td className={cell}><Link href={`${link({ edit: c.id })}#edit`} className="text-xs font-semibold text-primary hover:underline">Edit</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {people.map((p) => (
            <Card key={p.id}>
              <CardContent className="space-y-2 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{p.name}</p>
                    <p className="text-xs text-neutral-500">{p.designation}{away.has(p.id) && <span className="text-warning"> · {away.get(p.id)}</span>}</p>
                  </div>
                  <Badge variant={p.clients.length ? "secondary" : "outline"}>{p.clients.length ? `${p.clients.length} ${p.clients.length === 1 ? "client" : "clients"}` : "Free"}</Badge>
                </div>
                <p className="text-xs text-neutral-500">Leads {p.leads} · {p.openTasks} open {p.openTasks === 1 ? "task" : "tasks"}</p>
                {p.clients.length > 0 && (
                  <ul className="divide-y">
                    {p.clients.map((c) => <li key={c.id} className="flex justify-between gap-3 py-1.5"><Link href={`/clients/${c.id}`} className="min-w-0 break-words hover:underline">{c.name}</Link><span className="text-right text-xs text-neutral-500">{c.roles.join(", ")}</span></li>)}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
