import { createClient } from "@/app/actions/clients";
import { ClientForm } from "@/components/clients/client-form";
import { requireModule } from "@/lib/access";
import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export default async function NewClientPage() {
  await requireModule("clients");
  await requireRole(["ADMIN", "HR", "MANAGER"]);

  const employees = await prisma.employee.findMany({
    where: { status: "ACTIVE" },
    orderBy: { firstName: "asc" },
    select: { id: true, firstName: true, lastName: true },
  });

  return (
    <div className="space-y-6">
      <h1 className="page-title">Add client</h1>
      <ClientForm
        action={createClient}
        managers={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
        withContact
        submitLabel="Create client"
      />
    </div>
  );
}
