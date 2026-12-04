import { notFound } from "next/navigation";
import { removeTarget } from "@/app/actions/agency";
import { TargetForm } from "@/components/agency/client-forms";
import { ProgressList } from "@/components/agency/progress-list";
import { ClientHeader } from "@/components/agency/client-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { monthKey } from "@/lib/content";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { deliverableProgress } from "@/lib/deliverables";

export default async function TargetsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients", "deliverables");
  const { id } = await params;
  const a = await clientAccess(await verifySession(), id);
  if (!a) notFound();
  const rows = await deliverableProgress(monthKey(dateOnly()), id);

  return (
    <div className="max-w-3xl space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/targets" />
      <Card>
        <CardHeader><CardTitle>This month</CardTitle></CardHeader>
        <CardContent>
          {rows.length === 0 ? <p className="text-sm text-neutral-500">No deliverables set yet.</p> : <ProgressList rows={rows} canRecord={a.canWork} />}
        </CardContent>
      </Card>
      {a.canSetUp && (
        <Card>
          <CardHeader><CardTitle>Promised each month</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {rows.length > 0 && (
              <ul className="divide-y">
                {rows.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span>{r.name} · {r.monthly} a month</span>
                    <form action={removeTarget.bind(null, id, r.id)}>
                      <Button type="submit" size="xs" variant="ghost">Remove</Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <TargetForm clientId={id} count={rows.length} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
