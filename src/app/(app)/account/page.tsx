import { setEmailPreference } from "@/app/actions/account";
import { AccountForms } from "@/components/auth/account-forms";
import { Button } from "@/components/ui/button";
import { mailConfigured } from "@/lib/mail";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export default async function AccountPage() {
  const session = await verifySession();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
  const employee = await prisma.employee.findUniqueOrThrow({ where: { id: session.employeeId } });
  const codesLeft = user.backupCodes ? (JSON.parse(user.backupCodes) as string[]).length : 0;

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="page-title">My account</h1>
        <p className="text-sm text-neutral-500">{user.email}</p>
      </div>
      <form action={setEmailPreference.bind(null, !employee.emailNotify)} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-sm">
        <span>
          Email copies of notifications are <strong>{employee.emailNotify ? "on" : "off"}</strong>.
          {!mailConfigured() && <span className="block text-xs text-neutral-500">Email isn&apos;t set up for the company yet.</span>}
        </span>
        <Button type="submit" variant="outline" size="sm">Turn {employee.emailNotify ? "off" : "on"}</Button>
      </form>
      <AccountForms enabled={Boolean(user.totpEnabledAt)} required={(await getSettings()).requireTwoStep} codesLeft={codesLeft} />
    </div>
  );
}
