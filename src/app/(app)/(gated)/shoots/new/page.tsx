import { ShootRequestForm } from "@/components/agency/work-forms";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { verifySession } from "@/lib/dal";
import { workClients } from "@/lib/pickers";

export default async function NewShootPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await requireModule("shoots");
  const clients = await workClients(await verifySession());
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
