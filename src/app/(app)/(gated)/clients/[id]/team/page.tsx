import { notFound } from "next/navigation";
import { TeamForm } from "@/components/agency/client-forms";
import { ClientHeader } from "@/components/agency/client-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { JOB_LABEL, type JobRole } from "@/lib/agency";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients");
  const { id } = await params;
  const a = await clientAccess(await verifySession(), id);
  if (!a) notFound();
  const people = (await prisma.employee.findMany({ where: { status: { not: "EXITED" } }, orderBy: { firstName: "asc" } })).map((e) => ({
    id: e.id,
    name: `${e.firstName} ${e.lastName}`,
    jobRole: e.jobRole,
  }));
  const nameOf = (employeeId: string | null) => people.find((p) => p.id === employeeId)?.name ?? "Not chosen";

  return (
    <div className="max-w-3xl space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/team" />
      <Card>
        <CardContent>
          {a.canSetUp ? (
            <TeamForm clientId={id} people={people} leaderId={a.client.teamLeaderId ?? ""} allocated={a.client.allocations} canSetLeader={a.manager} />
          ) : (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-neutral-500">Team leader</dt><dd className="font-medium">{nameOf(a.client.teamLeaderId)}</dd></div>
              {a.client.allocations.map((x) => (
                <div key={`${x.employeeId}-${x.jobRole}`} className="flex justify-between">
                  <dt className="text-neutral-500">{JOB_LABEL[x.jobRole as JobRole]}</dt>
                  <dd className="font-medium">{nameOf(x.employeeId)}</dd>
                </div>
              ))}
            </dl>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
