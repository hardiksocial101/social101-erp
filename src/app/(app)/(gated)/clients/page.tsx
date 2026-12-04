import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isFinanceRole } from "@/lib/modules";
import { clientScope, myClientIds } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { canManageClients } from "@/lib/permissions";
import { humanize } from "@/lib/utils";

export default async function ClientsPage() {
  const session = await requireModule("clients");

  // Accountants list every client so they can bill them; everyone else sees their own.
  const finance = isFinanceRole(session.role);
  const mine = await myClientIds(session);
  const clients = await prisma.client.findMany({
    where: finance ? {} : { AND: [clientScope(session)] },
    include: {
      accountManager: { select: { firstName: true, lastName: true } },
      _count: { select: { projects: true } },
    },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="text-sm text-neutral-500">{clients.length} clients</p>
        </div>
        {canManageClients(session.role) && (
          <Button nativeButton={false} render={<Link href="/clients/new">Add client</Link>} />
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Client</TableHead>
              <TableHead>Industry</TableHead>
              <TableHead>Account manager</TableHead>
              <TableHead>Projects</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">
                  <Link href={!mine || mine.has(c.id) ? `/clients/${c.id}` : `/clients/${c.id}/billing`} className="hover:underline">
                    {c.name}
                  </Link>
                </TableCell>
                <TableCell>{c.industry ?? "—"}</TableCell>
                <TableCell>
                  {c.accountManager ? `${c.accountManager.firstName} ${c.accountManager.lastName}` : "—"}
                </TableCell>
                <TableCell>{c._count.projects}</TableCell>
                <TableCell>
                  <Badge variant={c.status === "ACTIVE" ? "default" : "secondary"}>{humanize(c.status)}</Badge>
                </TableCell>
              </TableRow>
            ))}
            {clients.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-sm text-neutral-500">
                  No clients yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
