import { notFound } from "next/navigation";
import { updateClient } from "@/app/actions/clients";
import { ClientForm } from "@/components/clients/client-form";
import { isOnClient } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients");
  const session = await requireRole(["ADMIN", "HR", "MANAGER"]);
  const { id } = await params;
  if (!(await isOnClient(session, id))) notFound();

  const [client, employees] = await Promise.all([
    prisma.client.findUnique({ where: { id } }),
    prisma.employee.findMany({
      where: { status: "ACTIVE" },
      orderBy: { firstName: "asc" },
      select: { id: true, firstName: true, lastName: true },
    }),
  ]);
  if (!client) notFound();

  return (
    <div className="space-y-6">
      <h1 className="page-title">Edit {client.name}</h1>
      <ClientForm
        action={updateClient.bind(null, id)}
        managers={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
        defaults={{
          name: client.name,
          industry: client.industry ?? "",
          website: client.website ?? "",
          status: client.status,
          accountManagerId: client.accountManagerId ?? "",
          startDate: client.startDate.toISOString().slice(0, 10),
          notes: client.notes ?? "",
        }}
        submitLabel="Save changes"
      />
    </div>
  );
}
