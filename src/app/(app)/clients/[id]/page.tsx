import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AddContactForm } from "@/components/clients/add-contact-form";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { canManageClients } from "@/lib/permissions";
import { formatDate } from "@/lib/date";

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await verifySession();
  const canManage = canManageClients(session.role);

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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">{client.name}</h1>
          <p className="text-sm text-neutral-500">
            {client.industry ?? "No industry set"} · client since {formatDate(client.startDate)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={client.status === "ACTIVE" ? "default" : "secondary"}>{client.status}</Badge>
          {canManage && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href={`/clients/${client.id}/edit`}>Edit</Link>}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-neutral-500">Details</CardTitle>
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
            <CardTitle className="text-sm font-medium text-neutral-500">Contacts</CardTitle>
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

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-medium text-neutral-500">Projects ({client.projects.length})</CardTitle>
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
                      {done}/{p.tasks.length} tasks · {p.status.replace("_", " ")}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
