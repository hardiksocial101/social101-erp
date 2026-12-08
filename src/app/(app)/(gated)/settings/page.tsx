import Link from "next/link";
import { saveAppraisalRules } from "@/app/actions/appraisals";
import { ActionForm } from "@/components/agency/action-form";
import { removeDepartment } from "@/app/actions/settings";
import { AccessForm, FixedRules, RoleRow } from "@/components/settings/access-form";
import { CheckInRulesForm, CompanyForm, DepartmentForm, LeaveAllowanceForm, LeaveStartForm, LeaveTypeForm, TestEmailButton, WorkRulesForm } from "@/components/settings/forms";
import { leaveStartMonth } from "@/lib/leave-ledger";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { googleConfigured, metaStatus } from "@/lib/ad-leads";
import { aiConfigured } from "@/lib/ai";
import { requireRole } from "@/lib/dal";
import { currentKey } from "@/lib/vault-core";
import { mailConfigured } from "@/lib/mail";
import { readChanges, ROLE_LABEL, ROLES } from "@/lib/modules";
import type { Role } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { needsTwoStep } from "@/lib/sign-in-rules";
import { googleReady } from "@/lib/google-sign-in";
import { metaReady } from "@/lib/meta/graph";

export default async function SettingsPage() {
  const session = await requireRole(["ADMIN", "HR"]);
  const admin = session.role === "ADMIN";
  const [settings, departments, leaveTypes, people, staff, allowances, leaveFrom] = await Promise.all([
    getSettings(),
    prisma.department.findMany({ include: { _count: { select: { employees: true } } }, orderBy: { name: "asc" } }),
    prisma.leaveType.findMany({ orderBy: { name: "asc" } }),
    admin ? prisma.employee.findMany({ where: { status: { not: "EXITED" } }, include: { user: { select: { role: true, totpEnabledAt: true } } }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }) : [],
    prisma.employee.findMany({ where: { status: { not: "EXITED" } }, select: { id: true, firstName: true, lastName: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }),
    prisma.leaveAllowance.findMany(),
    leaveStartMonth(),
  ]);
  const paidTypes = leaveTypes.filter((t) => t.isPaid && t.active);
  const changes = readChanges(settings.moduleAccess);
  const meta = metaStatus();
  const connections: [string, boolean, string][] = [
    ["Sending email", mailConfigured(), "SMTP_HOST, SMTP_USER, SMTP_PASS"],
    ["App address for links", Boolean(process.env.APP_URL), "APP_URL"],
    ["Sign in with Google", googleReady(), "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET"],
    ["AI assistant and meeting notes", aiConfigured(), "ANTHROPIC_API_KEY"],
    ["Meta ads and Instagram figures", metaReady(), "META_ACCESS_TOKEN"],
    ["Meta lead ads: webhook check", meta.verifyToken, "META_VERIFY_TOKEN"],
    ["Meta lead ads: signature", meta.appSecret, "META_APP_SECRET"],
    ["Meta lead ads: reading answers", meta.pageToken, "META_PAGE_TOKEN"],
    ["Google Ads lead forms", googleConfigured(), "GOOGLE_LEADS_KEY"],
    ["Encryption key for sensitive data", Boolean(currentKey()), "DATA_KEY"],
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="text-sm text-neutral-500">{admin ? "Company, access and rules" : "Departments and leave"}</p>
        {admin && (
          <p className="mt-2 flex flex-wrap gap-4 text-sm font-semibold text-primary">
            <Link href="/settings/activity" className="hover:underline">Activity log</Link>
            <Link href="/settings/data" className="hover:underline">Data protection</Link>
          </p>
        )}
      </div>

      <Tabs defaultValue={admin ? "company" : "departments"}>
        <TabsList className="h-auto max-w-full flex-wrap justify-start rounded-2xl *:flex-none *:px-3 *:py-1.5 group-data-horizontal/tabs:h-auto">
          {admin && <TabsTrigger value="company">Company</TabsTrigger>}
          {admin && <TabsTrigger value="access">Module access</TabsTrigger>}
          {admin && <TabsTrigger value="people">People &amp; roles</TabsTrigger>}
          {admin && <TabsTrigger value="rules">Work rules</TabsTrigger>}
          <TabsTrigger value="departments">Departments</TabsTrigger>
          <TabsTrigger value="leave">Leave types</TabsTrigger>
          {admin && <TabsTrigger value="connections">Connections</TabsTrigger>}
        </TabsList>

        {admin && (
          <TabsContent value="access" className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Fixed rules</CardTitle></CardHeader>
              <CardContent><FixedRules /></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Access by role</CardTitle></CardHeader>
              <CardContent><AccessForm key={settings.moduleAccess ?? "standard"} changes={changes} /></CardContent>
            </Card>
          </TabsContent>
        )}

        {admin && (
          <TabsContent value="people">
            <Card>
              <CardHeader><CardTitle>Who has which role</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-neutral-500">
                  {ROLES.map((r) => `${ROLE_LABEL[r]} ${people.filter((p) => p.user.role === r).length}`).join(" · ")}
                </p>
                <ul className="divide-y">
                  {people.map((p) => (
                    <RoleRow key={p.id} employeeId={p.id} name={`${p.firstName} ${p.lastName}`} detail={`${p.designation}${p.user.totpEnabledAt ? " · two-step on" : needsTwoStep(p.user.role as Role, settings.requireTwoStep) ? " · must set up two-step at next sign-in" : ""}`} role={p.user.role as Role} self={p.id === session.employeeId} />
                  ))}
                </ul>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {admin && (
          <TabsContent value="connections" className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Connections</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <ul className="divide-y text-sm">
                  {connections.map(([label, set, key]) => (
                    <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="min-w-0"><span className="block font-semibold">{label}</span><span className="block font-mono text-xs break-all text-neutral-500">{key}</span></span>
                      <Badge variant={set ? "default" : "outline"}>{set ? "Set" : "Not set"}</Badge>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-neutral-500">These are added in the hosting settings and are never shown here.</p>
                <TestEmailButton />
              </CardContent>
            </Card>
            <p className="text-sm text-neutral-500">
              Website and ad lead setup is under <Link href="/crm/connect" className="font-semibold text-primary hover:underline">Leads → Website &amp; ads</Link>.
            </p>
          </TabsContent>
        )}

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
                <CardTitle>Check-in</CardTitle>
              </CardHeader>
              <CardContent>
                <CheckInRulesForm values={settings} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Appraisal scoring</CardTitle>
              </CardHeader>
              <CardContent>
                <ActionForm action={saveAppraisalRules} submit="Save scoring" fields={[
                  { name: "graceMinutes", label: "Grace time (minutes)", type: "number", defaultValue: settings.graceMinutes, required: true },
                  { name: "weightPunctuality", label: "Weight: punctuality", type: "number", defaultValue: settings.weightPunctuality, required: true },
                  { name: "weightProductivity", label: "Weight: productivity", type: "number", defaultValue: settings.weightProductivity, required: true },
                  { name: "weightClientRating", label: "Weight: client rating", type: "number", defaultValue: settings.weightClientRating, required: true },
                  { name: "weightTeamwork", label: "Weight: helping each other", type: "number", defaultValue: settings.weightTeamwork, required: true },
                  { name: "weightIdeas", label: "Weight: ideas", type: "number", defaultValue: settings.weightIdeas, required: true },
                ]} />
              </CardContent>
            </Card>
            <p className="text-sm text-neutral-500">
              Salary deductions are under{" "}
              <Link href="/payroll" className="font-semibold text-primary hover:underline">Payroll &amp; payslips</Link>, holidays under{" "}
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

        <TabsContent value="leave" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Leave types</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {leaveTypes.map((l) => (
                <LeaveTypeForm key={l.id} id={l.id} values={{ name: l.name, code: l.code, monthlyDays: l.monthlyDays, isPaid: l.isPaid, active: l.active }} />
              ))}
              <p className="pt-2 text-sm font-semibold">Add another</p>
              <LeaveTypeForm key={leaveTypes.length} id={null} />
              <p className="text-xs text-neutral-500">
                Each person gets the paid days of every offered type each month. Unused days carry over; leave beyond what is available is
                unpaid. Types that aren&apos;t offered can&apos;t be requested.
              </p>
            </CardContent>
          </Card>
          {paidTypes.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Paid leave a month for each person</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="divide-y">
                  {staff.map((p) => (
                    <LeaveAllowanceForm
                      key={p.id}
                      employeeId={p.id}
                      name={`${p.firstName} ${p.lastName}`}
                      types={paidTypes.map((t) => ({ id: t.id, name: t.name, monthlyDays: t.monthlyDays }))}
                      values={Object.fromEntries(allowances.filter((a) => a.employeeId === p.id).map((a) => [a.leaveTypeId, a.monthlyDays]))}
                    />
                  ))}
                </div>
                <p className="pt-2 text-xs text-neutral-500">Leave a box empty to use the standard figure shown in it.</p>
              </CardContent>
            </Card>
          )}
          {admin && (
            <Card>
              <CardHeader>
                <CardTitle>Monthly leave and pay by hours start from</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <LeaveStartForm value={leaveFrom} />
                <p className="text-xs text-neutral-500">
                  From this month, salary follows hours counted against the month&apos;s working hours, and leave is given monthly. Payslips
                  for earlier months keep counting absent days, and leave there uses the yearly balance.
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
