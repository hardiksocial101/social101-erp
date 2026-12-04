import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { assignLead, convertLead, deleteLead } from "@/app/actions/crm";
import { selectClass } from "@/components/agency/ui";
import { ActivityForm, LeadForm, RetryMeta, StageForm } from "@/components/crm/forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SERVICE_LABEL, Service } from "@/lib/agency";
import { seesAllLeads, workableLead } from "@/lib/crm";
import { ACTIVITY_LABEL, OPEN_STAGES, SOURCE_LABEL, STAGE_LABEL, whatsappLink } from "@/lib/crm-shared";
import { verifySession } from "@/lib/dal";
import { formatDateTime } from "@/lib/date";
import { canManageClients } from "@/lib/permissions";
import { peopleOptions } from "@/lib/pickers";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await verifySession();
  const { id } = await params;
  const lead = await workableLead(session, id);
  if (!lead) notFound();
  if (lead.duplicateOfId) redirect(`/crm/${lead.duplicateOfId}`);
  const all = await seesAllLeads(session);
  const activities = await prisma.leadActivity.findMany({ where: { leadId: id }, include: { by: true }, orderBy: { createdAt: "desc" } });
  const services = (lead.services ?? "").split(",").filter(Boolean);
  const origin = [
    ["Campaign", lead.campaign ?? lead.utmCampaign],
    ["Ad", lead.adName],
    ["Traffic", [lead.utmSource, lead.utmMedium].filter(Boolean).join(" / ")],
    ["Page", lead.pageUrl?.split("?")[0]],
  ].filter(([, v]) => v);
  const contact = "inline-flex items-center rounded-full border border-input bg-card px-4 py-2 text-sm font-medium hover:bg-accent";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/crm" className="eyebrow hover:underline">Leads</Link>
        <h1 className="page-title mt-1 break-words">{lead.name}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-500">
          {lead.company}<Badge>{STAGE_LABEL[lead.stage]}</Badge><Badge variant="outline">{SOURCE_LABEL[lead.source] ?? lead.source}</Badge>{lead.isTest && <Badge variant="secondary">Test</Badge>}
          <span>received {formatDateTime(lead.createdAt)}</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {lead.phone && <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className={contact}>Call {lead.phone}</a>}
        {lead.phone && <a href={whatsappLink(lead.phone)} target="_blank" rel="noreferrer noopener" className={contact}>WhatsApp</a>}
        {lead.email && <a href={`mailto:${lead.email}`} className={cn(contact, "break-all")}>{lead.email}</a>}
      </div>
      {lead.needsDetails && (
        <Card><CardContent className="space-y-2 text-sm"><p>Meta told us about this lead, but their answers haven&apos;t been fetched yet.</p><RetryMeta leadId={id} /></CardContent></Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          {(lead.message || services.length > 0 || lead.budget) && (
            <Card>
              <CardHeader><CardTitle>What they need</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {services.length > 0 && <p className="font-medium">{services.map((x) => SERVICE_LABEL[x as Service] ?? x).join(" · ")}</p>}
                {lead.budget && <p>Budget: {lead.budget}</p>}
                {lead.message && <p className="break-words whitespace-pre-wrap">{lead.message}</p>}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>Log a touch</CardTitle></CardHeader>
            <CardContent><ActivityForm leadId={id} count={activities.length} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>History</CardTitle></CardHeader>
            <CardContent>
              {activities.length === 0 ? <p className="text-sm text-neutral-500">Nothing yet.</p> : (
                <ol className="space-y-3">
                  {activities.map((a) => (
                    <li key={a.id} className={cn("text-sm", a.kind === "STAGE" ? "text-neutral-500" : "rounded-xl border p-3")}>
                      <p className="text-xs text-neutral-500"><span className="font-semibold">{ACTIVITY_LABEL[a.kind] ?? a.kind}</span> · {a.by ? `${a.by.firstName} · ` : ""}{formatDateTime(a.createdAt)}</p>
                      <p className="break-words whitespace-pre-wrap">{a.body}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Pipeline</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              <StageForm key={lead.stage} leadId={id} stage={lead.stage} />
              {lead.lostReason && <p className="text-neutral-600">Lost: {lead.lostReason}</p>}
              {lead.nextFollowUpAt && OPEN_STAGES.includes(lead.stage) && <p>Next follow-up: <strong>{formatDateTime(lead.nextFollowUpAt)}</strong></p>}
              {all ? (
                <form action={assignLead.bind(null, id)} className="flex flex-wrap gap-2">
                  <select key={lead.ownerId ?? ""} name="ownerId" aria-label="Owner" defaultValue={lead.ownerId ?? ""} className={cn(selectClass, "w-56")}><option value="">Unassigned</option>{(await peopleOptions()).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
                  <Button type="submit" variant="outline">Assign</Button>
                </form>
              ) : null}
              {lead.stage === "WON" && (lead.clientId ? (
                <Link href={`/clients/${lead.clientId}`} className="block font-semibold text-primary hover:underline">Open the client</Link>
              ) : canManageClients(session.role) ? (
                <form action={convertLead.bind(null, id)}><Button type="submit">Make them a client and onboard</Button></form>
              ) : <p className="text-neutral-500">A manager can now set them up as a client.</p>)}
            </CardContent>
          </Card>
          {origin.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Where they came from</CardTitle></CardHeader>
              <CardContent><dl className="space-y-1 text-sm">{origin.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-neutral-500">{k}</dt><dd className="min-w-0 text-right break-all">{v}</dd></div>)}</dl></CardContent>
            </Card>
          )}
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-primary">Edit details</summary>
            <Card className="mt-3"><CardContent><LeadForm leadId={id} values={{ name: lead.name, company: lead.company ?? "", phone: lead.phone ?? "", email: lead.email ?? "", city: lead.city ?? "", budget: lead.budget ?? "", value: lead.value?.toString() ?? "", message: lead.message ?? "", source: lead.source, services }} /></CardContent></Card>
          </details>
          {session.role === "ADMIN" && <form action={deleteLead.bind(null, id)}><Button type="submit" size="sm" variant="ghost">Delete (spam or test entry)</Button></form>}
        </div>
      </div>
    </div>
  );
}
