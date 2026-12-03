import { redirect } from "next/navigation";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { AuthShell } from "@/components/brand/auth-shell";
import { pendingAccount } from "@/lib/pending-login";

export default async function NewPasswordPage() {
  const current = await pendingAccount();
  if (!current?.pending.verified || !current.user.mustChangePassword) redirect("/login");

  return (
    <AuthShell title="Choose your own password" subtitle="Replace the one you were given. At least 10 characters.">
      <NewPasswordForm />
    </AuthShell>
  );
}
