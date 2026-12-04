import { ShootRequestForm } from "@/components/agency/work-forms";
import { Card, CardContent } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { canRunProduction } from "@/lib/client-access";
import { requireModule } from "@/lib/access";
import { workClients } from "@/lib/pickers";

export default async function NewShootPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const session = await requireModule("shoots");
  // The production head books shoots for any client.
  const clients = (await canRunProduction(session))
    ? (await prisma.client.findMany({ where: { status: { not: "CHURNED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } })).map((c) => ({ id: c.id, label: c.name }))
    : await workClients(session);
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="page-title">Request a shoot</h1>
      {clients.length === 0 ? (
        <p className="text-sm text-neutral-500">You need to be on a client&apos;s team to request a shoot.</p>
      ) : (
        <Card><CardContent><ShootRequestForm clients={clients} client={(await searchParams).client} /></CardContent></Card>
      )}
    </div>
  );
}
