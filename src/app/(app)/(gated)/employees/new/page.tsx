import { createEmployee } from "@/app/actions/employees";
import { EmployeeForm } from "@/components/employees/employee-form";
import { requireModule } from "@/lib/access";
import { requireRole } from "@/lib/dal";
import { nextEmployeeCode } from "@/lib/employee-code";
import { prisma } from "@/lib/prisma";

export default async function NewEmployeePage() {
  await requireModule("employees");
  await requireRole(["ADMIN", "HR"]);

  const [departments, employees] = await Promise.all([
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.employee.findMany({ orderBy: { firstName: "asc" } }),
  ]);
  const newestFirst = [...employees].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Add employee</h1>
        <p className="text-sm text-neutral-500">Creates a login and an HR profile.</p>
      </div>
      <EmployeeForm
        action={createEmployee}
        departments={departments.map((d) => ({ id: d.id, label: d.name }))}
        managers={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
        suggestedCode={nextEmployeeCode(newestFirst.map((e) => e.employeeCode))}
        submitLabel="Create employee"
      />
    </div>
  );
}
