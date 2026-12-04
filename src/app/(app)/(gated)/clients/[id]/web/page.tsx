import { notFound } from "next/navigation";
import { addWebsite, updateWebsite } from "@/app/actions/growth";
import { ActionForm, type FieldSpec } from "@/components/agency/action-form";
import { ClientHeader } from "@/components/agency/client-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export default async function WebPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients");
  const { id } = await params;
  const a = await clientAccess(await verifySession(), id);
  if (!a) notFound();
  const sites = await prisma.clientWebsite.findMany({ where: { clientId: id }, orderBy: { domain: "asc" } });
  const soon = new Date(dateOnly().getTime() + 30 * 86_400_000);
  const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? "";
  const fields = (s?: (typeof sites)[number]): FieldSpec[] => [
    { name: "domain", label: "Domain", required: true, defaultValue: s?.domain, placeholder: "example.com" },
    { name: "platform", label: "Built with", defaultValue: s?.platform ?? "" },
    { name: "registrar", label: "Domain registrar", defaultValue: s?.registrar ?? "" },
    { name: "hosting", label: "Hosting", defaultValue: s?.hosting ?? "" },
    { name: "domainExpiry", label: "Domain renews", type: "date", defaultValue: iso(s?.domainExpiry ?? null) },
    { name: "hostingExpiry", label: "Hosting renews", type: "date", defaultValue: iso(s?.hostingExpiry ?? null) },
    { name: "sslExpiry", label: "SSL expires", type: "date", defaultValue: iso(s?.sslExpiry ?? null) },
    { name: "notes", label: "Notes", type: "textarea", defaultValue: s?.notes ?? "" },
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/web" />
      <p className="text-sm text-neutral-500">Save logins under the Logins tab. Raise website work as a Request of type Website.</p>
      {sites.map((s) => (
        <Card key={s.id}>
          <CardHeader><CardTitle className="break-all">{s.domain}</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-neutral-500">{[s.platform, s.registrar, s.hosting].filter(Boolean).join(" · ") || "No details yet"}</p>
            <ul className="space-y-1">
              {([["Domain", s.domainExpiry], ["Hosting", s.hostingExpiry], ["SSL", s.sslExpiry]] as const).map(([label, date]) => date && (
                <li key={label} className={date <= soon ? "font-semibold text-destructive" : ""}>{label}: {formatDate(date)}{date <= soon && " — renew soon"}</li>
              ))}
            </ul>
            {s.notes && <p className="break-words whitespace-pre-wrap">{s.notes}</p>}
            {a.canWork && (
              <details>
                <summary className="cursor-pointer font-semibold text-primary">Edit</summary>
                <div className="mt-3">
                  <ActionForm action={updateWebsite.bind(null, id, s.id)} submit="Save" fields={fields(s)} />
                </div>
              </details>
            )}
          </CardContent>
        </Card>
      ))}
      {a.canWork && (
        <Card>
          <CardHeader><CardTitle>Add a website</CardTitle></CardHeader>
          <CardContent><ActionForm action={addWebsite.bind(null, id)} submit="Add website" resetKey={sites.length} fields={fields()} /></CardContent>
        </Card>
      )}
    </div>
  );
}
