import { RequestForm } from "@/components/agency/work-forms";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { peopleOptions, workClients } from "@/lib/pickers";

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const session = await requireModule("requests");
  const [clients, people] = await Promise.all([workClients(session), peopleOptions()]);
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="page-title">New request</h1>
      {clients.length === 0 ? (
        <p className="text-sm text-neutral-500">You need to be on a client&apos;s team to raise a request.</p>
      ) : (
        <Card><CardContent><RequestForm clients={clients} people={people} client={(await searchParams).client} /></CardContent></Card>
      )}
    </div>
  );
}
