import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireModule } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function EmployeesPage() {
  const session = await requireModule("employees");
  const canManage = session.role === "ADMIN" || session.role === "HR";

  const employees = await prisma.employee.findMany({
    include: { department: true, user: true },
    orderBy: { firstName: "asc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Employees</h1>
          <p className="text-sm text-neutral-500">{employees.length} people at Social101</p>
        </div>
        {canManage && (
          <Button nativeButton={false} render={<Link href="/employees/new">Add employee</Link>} />
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Designation</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="font-medium">
                  <Link href={`/employees/${e.id}`} className="hover:underline">
                    {e.firstName} {e.lastName}
                  </Link>
                  <div className="text-xs text-neutral-400">{e.employeeCode}</div>
                </TableCell>
                <TableCell>{e.designation}</TableCell>
                <TableCell>{e.department?.name ?? "—"}</TableCell>
                <TableCell className="text-neutral-500">{e.user.email}</TableCell>
                <TableCell>
                  <Badge variant={e.status === "ACTIVE" ? "default" : "secondary"}>{humanize(e.status)}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
