import { notFound } from "next/navigation";
import { CredentialForm, CredentialRow } from "@/components/agency/client-forms";
import { ClientHeader } from "@/components/agency/client-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { formatDateTime } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export default async function LoginsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("clients");
  const a = await clientAccess(session, id);
  if (!a) notFound();

  // The encrypted value is never selected, so it can't reach the page by accident.
  const logins = a.canUseLogins
    ? await prisma.clientCredential.findMany({ where: { clientId: id }, select: { id: true, platform: true, username: true, url: true }, orderBy: { platform: "asc" } })
    : [];
  const history = session.role === "ADMIN"
    ? await prisma.credentialAccess.findMany({ where: { credential: { clientId: id } }, include: { employee: true, credential: { select: { platform: true } } }, orderBy: { createdAt: "desc" }, take: 20 })
    : [];

  return (
    <div className="max-w-3xl space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/logins" />
      {!a.canUseLogins ? (
        <p className="text-sm text-neutral-500">Saved logins are for this client&apos;s brand strategist and admins.</p>
      ) : (
        <>
          <Card>
            <CardHeader><CardTitle>Saved logins</CardTitle></CardHeader>
            <CardContent>
              {logins.length === 0 ? (
                <p className="text-sm text-neutral-500">None saved yet.</p>
              ) : (
                <ul className="divide-y">
                  {logins.map((l) => <CredentialRow key={l.id} clientId={id} {...l} editable={a.canEditLogins} />)}
                </ul>
              )}
              <p className="mt-3 text-xs text-neutral-500">Passwords are stored encrypted. Each reveal is recorded.</p>
            </CardContent>
          </Card>
          {a.canEditLogins && (
            <Card>
              <CardHeader><CardTitle>Add a login</CardTitle></CardHeader>
              <CardContent><CredentialForm clientId={id} count={logins.length} /></CardContent>
            </Card>
          )}
          {history.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Recent reveals</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm text-neutral-600">
                  {history.map((h) => (
                    <li key={h.id}>{h.employee.firstName} {h.employee.lastName} · {h.credential.platform} · {formatDateTime(h.createdAt)}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
