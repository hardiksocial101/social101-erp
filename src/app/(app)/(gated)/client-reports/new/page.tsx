import { ReportForm } from "@/components/agency/work-forms";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { workClients } from "@/lib/pickers";

export default async function NewReportPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await requireModule("client-reports");
  const clients = await workClients(await verifySession());
  // Defaults to last week, which is what Monday's report covers.
  const lastWeek = new Date(dateOnly().getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="page-title">New client report</h1>
      {clients.length === 0 ? (
        <p className="text-sm text-neutral-500">You need to be on a client&apos;s team to write a report.</p>
      ) : (
        <Card><CardContent><ReportForm clients={clients} client={(await searchParams).client} today={lastWeek} /></CardContent></Card>
      )}
    </div>
  );
}
