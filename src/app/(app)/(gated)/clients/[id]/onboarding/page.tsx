import { notFound } from "next/navigation";
import { OnboardingForm, ServicesForm } from "@/components/agency/client-forms";
import { ClientHeader } from "@/components/agency/ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";

export default async function OnboardingPage({ params }: { params: Promise<{ id: string }> }) {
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
            <CardHeader><CardTitle>Brief, Drive and billing</CardTitle></CardHeader>
            <CardContent>
              <OnboardingForm
                clientId={c.id}
                billing={a.canSeeBilling}
                values={{
                  brief: c.brief ?? "",
                  goals: c.goals ?? "",
                  driveFolderUrl: c.driveFolderUrl ?? "",
                  // Billing values only reach the browser for people allowed to see them.
                  legalName: a.canSeeBilling ? (c.legalName ?? "") : "",
                  gstin: a.canSeeBilling ? (c.gstin ?? "") : "",
                  billingEmail: a.canSeeBilling ? (c.billingEmail ?? "") : "",
                  billingAddress: a.canSeeBilling ? (c.billingAddress ?? "") : "",
                  monthlyFee: a.canSeeBilling ? String(c.monthlyFee ?? "") : "",
                  billingTerms: a.canSeeBilling ? (c.billingTerms ?? "") : "",
                }}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
