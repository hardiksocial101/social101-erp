import { createClient } from "@/app/actions/clients";
import { ClientForm } from "@/components/clients/client-form";
import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export default async function NewClientPage() {
  await requireRole(["ADMIN", "HR", "MANAGER"]);

  const employees = await prisma.employee.findMany({
    where: { status: "ACTIVE" },
    orderBy: { firstName: "asc" },
    select: { id: true, firstName: true, lastName: true },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Add client</h1>
      <ClientForm
        action={createClient}
        managers={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
        withContact
        submitLabel="Create client"
      />
    </div>
  );
}
