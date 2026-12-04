import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { FolderOpen } from "lucide-react";
import { ProgressList } from "@/components/agency/progress-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { JOB_LABEL, REQUEST_STATUS, SERVICE_LABEL, SHOOT_STATUS, AREA_LABEL, type JobRole, type Service } from "@/lib/agency";
import { allowedModules } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { monthKey } from "@/lib/content";
import { dateOnly, formatDate } from "@/lib/date";
import { deliverableProgress } from "@/lib/deliverables";
import { prisma } from "@/lib/prisma";
import type { SessionPayload } from "@/lib/session";
import { humanize } from "@/lib/utils";

/** Everything about one client in one place. */
export async function ClientHub({ session, clientId }: { session: SessionPayload; clientId: string }) {
  const a = await clientAccess(session, clientId);
  if (!a) return null;
  const allowed = await allowedModules(session.role);
  const c = a.client;
  const today = dateOnly();
  const [progress, posts, shoots, reports, requests, leader, members] = await Promise.all([
    deliverableProgress(monthKey(today), clientId),
    prisma.socialPost.findMany({ where: { clientId, scheduledFor: { gte: today } }, orderBy: { scheduledFor: "asc" }, take: 5 }),
    prisma.shoot.findMany({ where: { clientId, status: { in: ["REQUESTED", "SCHEDULED", "COMPLETED"] } }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.clientReport.findMany({ where: { clientId }, orderBy: { periodStart: "desc" }, take: 5 }),
    prisma.workRequest.findMany({ where: { clientId, status: { not: "APPROVED" } }, orderBy: { dueDate: "asc" }, take: 6 }),
    c.teamLeaderId ? prisma.employee.findUnique({ where: { id: c.teamLeaderId } }) : null,
    prisma.clientAllocation.findMany({ where: { clientId }, include: { employee: true } }),
  ]);
  const folders = [
    ...(c.driveFolderUrl ? [{ label: "Client folder", url: c.driveFolderUrl }] : []),
    ...c.services.filter((s) => s.driveUrl).map((s) => ({ label: SERVICE_LABEL[s.service as Service], url: s.driveUrl! })),
    ...shoots.filter((s) => s.driveUrl).map((s) => ({ label: `Shoot: ${s.title}`, url: s.driveUrl! })),
  ];

  const list = (title: string, href: string, rows: { key: string; href: string; text: string; meta: string }[], empty: string) => (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{title}</CardTitle>
        <Link href={href} className="text-xs font-semibold text-primary hover:underline">Open</Link>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="text-sm text-neutral-500">{empty}</p> : (
          <ul className="space-y-2 text-sm">
            {rows.map((r) => (
              <li key={r.key} className="flex justify-between gap-3">
                <Link href={r.href} className="truncate font-medium hover:underline">{r.text}</Link>
                <span className="shrink-0 text-neutral-500">{r.meta}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Team</CardTitle></CardHeader>
        <CardContent className="space-y-1.5 text-sm">
          <p className="flex justify-between"><span className="text-neutral-500">Team leader</span><span className="font-medium">{leader ? `${leader.firstName} ${leader.lastName}` : "Not chosen"}</span></p>
          {members.map((m) => (
            <p key={`${m.employeeId}-${m.jobRole}`} className="flex justify-between gap-3">
              <span className="text-neutral-500">{JOB_LABEL[m.jobRole as JobRole]}</span>
              <span className="font-medium">{m.employee.firstName} {m.employee.lastName}</span>
            </p>
          ))}
          <p className="border-t pt-2 text-neutral-500">Services: {c.services.length ? c.services.map((s) => SERVICE_LABEL[s.service as Service]).join(", ") : "none selected"}</p>
        </CardContent>
      </Card>
      {allowed.includes("deliverables") && <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>This month&apos;s deliverables</CardTitle>
          <Link href={`/clients/${clientId}/targets`} className="text-xs font-semibold text-primary hover:underline">Open</Link>
        </CardHeader>
        <CardContent>{progress.length ? <ProgressList rows={progress} canRecord={a.canWork} /> : <p className="text-sm text-neutral-500">None set yet.</p>}</CardContent>
      </Card>}
      <Card>
        <CardHeader><CardTitle>Drive folders and brief</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {folders.length === 0 && <p className="text-neutral-500">No Drive links yet. Add them under Onboarding.</p>}
          <ul className="space-y-1">
            {folders.map((f) => (
              <li key={f.label + f.url}>
                <FileLink href={f.url} name={f.label} className="inline-flex items-center gap-2 font-semibold text-primary hover:underline">
                  <FolderOpen className="size-4" /> {f.label}
                </FileLink>
              </li>
            ))}
          </ul>
          {c.brief && <div><p className="font-semibold">Brief</p><p className="break-words whitespace-pre-wrap text-neutral-600">{c.brief}</p></div>}
          {c.goals && <div><p className="font-semibold">Goals</p><p className="break-words whitespace-pre-wrap text-neutral-600">{c.goals}</p></div>}
          {c.services.filter((s) => s.goals || s.objectives).map((s) => (
            <div key={s.service}>
              <p className="font-semibold">{SERVICE_LABEL[s.service as Service]}</p>
              <p className="break-words whitespace-pre-wrap text-neutral-600">{[s.goals, s.objectives].filter(Boolean).join("\n")}</p>
            </div>
          ))}
        </CardContent>
      </Card>
      {allowed.includes("content") && list("Upcoming content", `/content?client=${clientId}`, posts.map((p) => ({ key: p.id, href: `/content/${p.id}`, text: p.title, meta: formatDate(p.scheduledFor) })), "Nothing scheduled.")}
      {allowed.includes("requests") && list("Open requests", `/requests?client=${clientId}`, requests.map((r) => ({ key: r.id, href: `/requests/${r.id}`, text: r.title, meta: REQUEST_STATUS[r.status] })), "No open requests.")}
      {allowed.includes("shoots") && list("Shoots", `/shoots?client=${clientId}`, shoots.map((s) => ({ key: s.id, href: `/shoots/${s.id}`, text: s.title, meta: s.date ? formatDate(s.date) : SHOOT_STATUS[s.status] })), "No shoots yet.")}
      {allowed.includes("client-reports") && list("Reports", `/client-reports?client=${clientId}`, reports.map((r) => ({ key: r.id, href: `/client-reports/${r.id}`, text: `${humanize(r.cadence)} ${AREA_LABEL[r.area].toLowerCase()}`, meta: formatDate(r.periodStart) })), "No reports yet.")}
    </div>
  );
}
