import { AccountForms } from "@/components/auth/account-forms";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

export default async function AccountPage() {
  const session = await verifySession();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
  const codesLeft = user.backupCodes ? (JSON.parse(user.backupCodes) as string[]).length : 0;

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="page-title">My account</h1>
        <p className="text-sm text-neutral-500">{user.email}</p>
      </div>
      <AccountForms enabled={Boolean(user.totpEnabledAt)} required={(await getSettings()).requireTwoStep} codesLeft={codesLeft} />
    </div>
  );
}
