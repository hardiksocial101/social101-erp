import Link from "next/link";
import { requireModule } from "@/lib/access";
import { JOB_LABEL, type JobRole } from "@/lib/agency";
import { resetAuthenticator } from "@/app/actions/employees";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function EmployeeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireModule("employees");
  const canManage = session.role === "ADMIN" || session.role === "HR";

  const employee = await prisma.employee.findUnique({
    where: { id },
    include: {
      user: true,
      department: true,
      manager: true,
      directReports: true,
    },
  });

  if (!employee) notFound();

  const fields: [string, string][] = [
    ["Email", employee.user.email],
    ["Team role", employee.jobRole ? (JOB_LABEL[employee.jobRole as JobRole] ?? employee.jobRole) : "—"],
    ["Phone", employee.phone ?? "—"],
    ["Department", employee.department?.name ?? "—"],
    ["Manager", employee.manager ? `${employee.manager.firstName} ${employee.manager.lastName}` : "—"],
    ["Employment type", employee.employmentType.replace("_", " ")],
    ["Date of joining", employee.dateOfJoining.toLocaleDateString("en-IN")],
    // Colleagues see the day; the year is for HR and the person themselves.
    ["Birthday", employee.dateOfBirth ? employee.dateOfBirth.toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC", ...((canManage || employee.id === session.employeeId) && { year: "numeric" }) }) : "—"],
    ["System role", employee.user.role],
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            {employee.firstName} {employee.lastName}
          </h1>
          <p className="text-sm text-neutral-500">
            {employee.designation} · {employee.employeeCode}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={employee.status === "ACTIVE" ? "default" : "secondary"}>{humanize(employee.status)}</Badge>
          {session.role === "ADMIN" && employee.id !== session.employeeId && employee.user.totpEnabledAt && (
            <form action={resetAuthenticator.bind(null, employee.id)}>
              <Button type="submit" variant="outline" title="Use if they lost their phone. They can then sign in with their password and set it up again.">
                Reset authenticator
              </Button>
            </form>
          )}
          {canManage && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href={`/employees/${employee.id}/edit`}>Edit</Link>}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3">
              {fields.map(([label, value]) => (
                <div key={label} className="flex justify-between text-sm">
                  <dt className="text-neutral-500">{label}</dt>
                  <dd className="text-neutral-900">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              Direct reports ({employee.directReports.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {employee.directReports.length === 0 ? (
              <p className="text-sm text-neutral-500">No direct reports.</p>
            ) : (
              <ul className="space-y-2">
                {employee.directReports.map((dr) => (
                  <li key={dr.id} className="text-sm">
                    <Link href={`/employees/${dr.id}`} className="text-neutral-700 hover:underline">
                      {dr.firstName} {dr.lastName}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
