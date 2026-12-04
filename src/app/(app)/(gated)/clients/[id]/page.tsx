import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AddContactForm } from "@/components/clients/add-contact-form";
import { ClientHub } from "@/components/agency/client-hub";
import { ClientHeader } from "@/components/agency/client-header";
import { ClientApprovals } from "@/components/content/client-approvals";
import { isFinanceRole } from "@/lib/modules";
import { clientAccess } from "@/lib/client-access";
import { allowedModules, requireModule } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { canManageClients, canSignOffContent } from "@/lib/permissions";
import { formatDate } from "@/lib/date";
import { humanize } from "@/lib/utils";

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("clients");
  const canManage = canManageClients(session.role);
  const allowed = await allowedModules(session.role);

  const a = await clientAccess(session, id);
  if (!a) {
    if (isFinanceRole(session.role)) redirect(`/clients/${id}/billing`);
    notFound();
  }

  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      accountManager: true,
      contacts: { orderBy: [{ isPrimary: "desc" }, { name: "asc" }] },
      projects: {
        orderBy: { createdAt: "desc" },
        include: { tasks: { select: { status: true } } },
      },
    },
  });
  if (!client) notFound();

  // Review links are secrets, so they are only loaded for people allowed to manage them.
  const signOff = canSignOffContent(session, client);
  const reviewLinks = signOff
    ? await prisma.reviewLink.findMany({ where: { clientId: id, revokedAt: null }, orderBy: { createdAt: "desc" } })
    : [];

  return (
    <div className="space-y-6">
      <ClientHeader clientId={client.id} name={client.name} active="" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-500">
          {client.industry ?? "No industry set"} · client since {formatDate(client.startDate)}
        </p>
        <div className="flex items-center gap-2">
          <Badge variant={client.status === "ACTIVE" ? "default" : "secondary"}>{humanize(client.status)}</Badge>
          {canManage && <Button variant="outline" nativeButton={false} render={<Link href={`/clients/${client.id}/edit`}>Edit</Link>} />}
        </div>
      </div>

      <ClientHub session={session} clientId={client.id} />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Account manager</dt>
                <dd>
                  {client.accountManager
                    ? `${client.accountManager.firstName} ${client.accountManager.lastName}`
                    : "—"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Website</dt>
                <dd>{client.website ?? "—"}</dd>
              </div>
              {client.notes && (
                <div>
                  <dt className="text-neutral-500">Notes</dt>
                  <dd className="mt-1 text-neutral-700">{client.notes}</dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contacts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {client.contacts.length === 0 ? (
              <p className="text-sm text-neutral-500">No contacts yet.</p>
            ) : (
              <ul className="space-y-2">
                {client.contacts.map((c) => (
                  <li key={c.id} className="text-sm">
                    <span className="font-medium text-neutral-900">{c.name}</span>
                    {c.isPrimary && <Badge variant="secondary" className="ml-2">Primary</Badge>}
                    <div className="text-neutral-500">
                      {[c.role, c.email, c.phone].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {canManage && <AddContactForm clientId={client.id} />}
          </CardContent>
        </Card>
      </div>

      {allowed.includes("projects") && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Projects ({client.projects.length})</CardTitle>
            {canManage && (
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<Link href={`/projects/new?clientId=${client.id}`}>New project</Link>}
              />
            )}
          </CardHeader>
          <CardContent>
            {client.projects.length === 0 ? (
              <p className="text-sm text-neutral-500">No projects yet.</p>
            ) : (
              <ul className="space-y-2">
                {client.projects.map((p) => {
                  const done = p.tasks.filter((t) => t.status === "DONE").length;
                  return (
                    <li key={p.id} className="flex items-center justify-between text-sm">
                      <Link href={`/projects/${p.id}`} className="font-medium text-neutral-900 hover:underline">
                        {p.name}
                      </Link>
                      <span className="text-neutral-500">
                        {done}/{p.tasks.length} tasks · {humanize(p.status)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {allowed.includes("content") && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Content approvals</CardTitle>
            <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/content?client=${client.id}`}>Content calendar</Link>} />
          </CardHeader>
          <CardContent>
            {signOff ? (
              <ClientApprovals
                clientId={client.id}
                links={reviewLinks.map((l) => ({ id: l.id, label: l.label, token: l.token, created: formatDate(l.createdAt), expires: l.expiresAt ? formatDate(l.expiresAt) : null, expired: Boolean(l.expiresAt && l.expiresAt < new Date()), used: l.lastUsedAt ? formatDate(l.lastUsedAt) : null }))}
                maxRevisionRounds={client.maxRevisionRounds}
                reviewWindowHours={client.reviewWindowHours}
              />
            ) : (
              <p className="text-sm text-neutral-500">Review links are managed by the account manager.</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
