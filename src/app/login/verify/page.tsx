import { redirect } from "next/navigation";
import { VerifyForm } from "@/components/auth/verify-form";
import { AuthShell } from "@/components/brand/auth-shell";
import { pendingAccount } from "@/lib/pending-login";

export default async function VerifyPage() {
  const current = await pendingAccount();
  if (!current?.user.totpEnabledAt) redirect("/login");

  return (
    <AuthShell title="Enter your code" subtitle="Open your authenticator app and type the code for Social101.">
      <VerifyForm />
    </AuthShell>
  );
}
