import Link from "next/link";
import { saveAppraisalRules } from "@/app/actions/appraisals";
import { ActionForm } from "@/components/agency/action-form";
import { removeDepartment } from "@/app/actions/settings";
import { CompanyForm, DepartmentForm, LeaveTypeForm, TestEmailButton, WorkRulesForm } from "@/components/settings/forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireRole } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export default async function SettingsPage() {
  const session = await requireRole(["ADMIN", "HR"]);
  const admin = session.role === "ADMIN";
  const [settings, departments, leaveTypes] = await Promise.all([
    getSettings(),
    prisma.department.findMany({ include: { _count: { select: { employees: true } } }, orderBy: { name: "asc" } }),
    prisma.leaveType.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="text-sm text-neutral-500">{admin ? "Company-wide setup" : "Departments and leave"}</p>
      </div>

      <Tabs defaultValue={admin ? "company" : "departments"}>
        <TabsList>
          {admin && <TabsTrigger value="company">Company</TabsTrigger>}
          {admin && <TabsTrigger value="rules">Work rules</TabsTrigger>}
          <TabsTrigger value="departments">Departments</TabsTrigger>
          <TabsTrigger value="leave">Leave types</TabsTrigger>
        </TabsList>

        {admin && (
          <TabsContent value="company">
            <Card>
              <CardContent>
                <CompanyForm
                  values={{
                    name: settings.name,
                    address: settings.address ?? "",
                    signatoryName: settings.signatoryName ?? "",
                    signatoryTitle: settings.signatoryTitle ?? "",
                  }}
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {admin && (
          <TabsContent value="rules" className="space-y-4">
            <Card>
              <CardContent>
                <WorkRulesForm values={settings} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Appraisal scoring</CardTitle>
              </CardHeader>
              <CardContent>
                <ActionForm action={saveAppraisalRules} submit="Save scoring" fields={[
                  { name: "officeStart", label: "Office starts at", type: "time", defaultValue: settings.officeStart, required: true },
                  { name: "graceMinutes", label: "Grace time (minutes)", type: "number", defaultValue: settings.graceMinutes, required: true },
                  { name: "weightPunctuality", label: "Weight: punctuality", type: "number", defaultValue: settings.weightPunctuality, required: true },
                  { name: "weightProductivity", label: "Weight: productivity", type: "number", defaultValue: settings.weightProductivity, required: true },
                  { name: "weightClientRating", label: "Weight: client rating", type: "number", defaultValue: settings.weightClientRating, required: true },
                  { name: "weightTeamwork", label: "Weight: helping each other", type: "number", defaultValue: settings.weightTeamwork, required: true },
                  { name: "weightIdeas", label: "Weight: ideas", type: "number", defaultValue: settings.weightIdeas, required: true },
                ]} />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <TestEmailButton />
              </CardContent>
            </Card>
            <p className="text-sm text-neutral-500">
              Salary deductions are under{" "}
              <Link href="/payroll" className="font-semibold text-primary hover:underline">Payroll</Link>, holidays under{" "}
              <Link href="/holidays" className="font-semibold text-primary hover:underline">Holidays</Link>, and each client&apos;s approval rules on the client page.
            </p>
          </TabsContent>
        )}

        <TabsContent value="departments">
          <Card>
            <CardContent className="space-y-4">
              <ul className="divide-y">
                {departments.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="font-medium">{d.name}</span>
                    <span className="flex items-center gap-3 text-neutral-500">
                      {d._count.employees} {d._count.employees === 1 ? "person" : "people"}
                      {d._count.employees === 0 && (
                        <form action={removeDepartment.bind(null, d.id)}>
                          <Button type="submit" size="xs" variant="destructive">Remove</Button>
                        </form>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <DepartmentForm count={departments.length} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leave">
          <Card>
            <CardHeader>
              <CardTitle>Leave types</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {leaveTypes.map((l) => (
                <LeaveTypeForm key={l.id} id={l.id} values={{ name: l.name, code: l.code, days: l.defaultDaysPerYear, isPaid: l.isPaid }} />
              ))}
              <p className="pt-2 text-sm font-semibold">Add another</p>
              <LeaveTypeForm key={leaveTypes.length} id={null} />
              <p className="text-xs text-neutral-500">Changing the days applies to balances created from now on, not ones people already have.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
