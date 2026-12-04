import { notFound } from "next/navigation";
import { OnboardingForm, ServicesForm } from "@/components/agency/client-forms";
import { ClientHeader } from "@/components/agency/client-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";

export default async function OnboardingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients");
  const { id } = await params;
  const a = await clientAccess(await verifySession(), id);
  if (!a) notFound();
  const c = a.client;

  return (
    <div className="max-w-3xl space-y-6">
      <ClientHeader clientId={c.id} name={c.name} active="/onboarding" />
      {!a.canSetUp ? (
        <p className="text-sm text-neutral-500">Onboarding details are edited by the team leader or a manager. What the team needs is on the Hub.</p>
      ) : (
        <>
          <Card>
            <CardHeader><CardTitle>Services and their goals</CardTitle></CardHeader>
            <CardContent>
              <ServicesForm
                clientId={c.id}
                values={Object.fromEntries(c.services.map((s) => [s.service, { goals: s.goals ?? "", objectives: s.objectives ?? "", driveUrl: s.driveUrl ?? "" }]))}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Brief and Drive</CardTitle></CardHeader>
            <CardContent>
              <OnboardingForm
                clientId={c.id}
                values={{ brief: c.brief ?? "", goals: c.goals ?? "", driveFolderUrl: c.driveFolderUrl ?? "" }}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
