import { setBirthday, setEmailPreference, signOutOtherDevices } from "@/app/actions/account";
import { AccountForms } from "@/components/auth/account-forms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mailConfigured } from "@/lib/mail";
import { verifySession } from "@/lib/dal";
import { formatDateTime } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { needsTwoStep, sessionLimits } from "@/lib/sign-in-rules";

function deviceName(agent: string | null) {
  const browser = /Edg\//.test(agent ?? "") ? "Edge" : /Chrome\//.test(agent ?? "") ? "Chrome" : /Firefox\//.test(agent ?? "") ? "Firefox" : /Safari\//.test(agent ?? "") ? "Safari" : "A browser";
  const system = /iPhone|iPad/.test(agent ?? "") ? "iPhone or iPad" : /Android/.test(agent ?? "") ? "Android" : /Mac OS/.test(agent ?? "") ? "Mac" : /Windows/.test(agent ?? "") ? "Windows" : "unknown device";
  return `${browser} on ${system}`;
}

export default async function AccountPage() {
  const session = await verifySession();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
  const employee = await prisma.employee.findUniqueOrThrow({ where: { id: session.employeeId } });
  const codesLeft = user.backupCodes ? (JSON.parse(user.backupCodes) as string[]).length : 0;
  const devices = await prisma.userSession.findMany({ where: { userId: user.id }, orderBy: { lastSeenAt: "desc" } });
  const limits = sessionLimits(session.role);
  const others = devices.filter((d) => d.id !== session.sid);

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
      <form action={setBirthday} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-sm">
        <label htmlFor="dateOfBirth">
          My birthday
          <span className="block text-xs text-neutral-500">Colleagues see the day and month, and get a wish posted in #general.</span>
        </label>
        <span className="flex gap-2">
          <Input id="dateOfBirth" name="dateOfBirth" type="date" defaultValue={employee.dateOfBirth?.toISOString().slice(0, 10) ?? ""} className="w-44" />
          <Button type="submit" variant="outline" size="sm">Save</Button>
        </span>
      </form>
      <div className="space-y-3 rounded-2xl border bg-card p-4 text-sm">
        <p>
          <strong>Where you&apos;re signed in</strong>
          <span className="block text-xs text-neutral-500">Your sign-in ends after {limits.idle / 3_600_000 === 1 ? "an hour" : `${limits.idle / 86_400_000} days`} without activity.</span>
        </p>
        <ul className="divide-y">
          {devices.map((d) => (
            <li key={d.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="min-w-0 flex-1 basis-40 break-words">{deviceName(d.device)}{d.id === session.sid && <strong> · this one</strong>}</span>
              <span className="text-xs text-neutral-500">last used {formatDateTime(d.lastSeenAt)}</span>
            </li>
          ))}
        </ul>
        {others.length > 0 && <form action={signOutOtherDevices}><Button type="submit" variant="outline" size="sm">Sign out everywhere else</Button></form>}
      </div>
      <AccountForms enabled={Boolean(user.totpEnabledAt)} required={needsTwoStep(session.role, (await getSettings()).requireTwoStep)} codesLeft={codesLeft} />
    </div>
  );
}
