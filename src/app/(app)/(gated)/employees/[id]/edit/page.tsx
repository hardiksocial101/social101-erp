import { notFound } from "next/navigation";
import { updateEmployee } from "@/app/actions/employees";
import { EmployeeForm } from "@/components/employees/employee-form";
import { requireModule } from "@/lib/access";
import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import type { EmployeeFormValues } from "@/lib/validations/employee";

export default async function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("employees");
  await requireRole(["ADMIN", "HR"]);
  const { id } = await params;

  const [employee, departments, employees] = await Promise.all([
    prisma.employee.findUnique({ where: { id }, include: { user: true } }),
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.employee.findMany({ orderBy: { firstName: "asc" } }),
  ]);

  if (!employee) notFound();

  const updateEmployeeWithId = updateEmployee.bind(null, id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">
          Edit {employee.firstName} {employee.lastName}
        </h1>
      </div>
      <EmployeeForm
        action={updateEmployeeWithId}
        departments={departments.map((d) => ({ id: d.id, label: d.name }))}
        managers={employees.filter((e) => e.id !== id).map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
        defaultValues={{
          email: employee.user.email,
          role: employee.user.role as EmployeeFormValues["role"],
          employeeCode: employee.employeeCode,
          firstName: employee.firstName,
          lastName: employee.lastName,
          designation: employee.designation,
          departmentId: employee.departmentId ?? "",
          managerId: employee.managerId ?? "",
          employmentType: employee.employmentType as EmployeeFormValues["employmentType"],
          status: employee.status as EmployeeFormValues["status"],
          dateOfJoining: employee.dateOfJoining.toISOString().slice(0, 10),
          phone: employee.phone ?? "",
          jobRole: employee.jobRole ?? "",
          dateOfBirth: employee.dateOfBirth?.toISOString().slice(0, 10) ?? "",
        }}
        submitLabel="Save changes"
      />
    </div>
  );
}
