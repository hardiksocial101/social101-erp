import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AuthShell } from "@/components/brand/auth-shell";
import { prisma } from "@/lib/prisma";
import { SetupForm } from "./setup-form";

// One-time page for an empty installation: it disappears once any account exists.
export default async function SetupPage() {
  await connection();
  if (!process.env.SETUP_TOKEN || (await prisma.user.count()) > 0) notFound();

  return (
    <AuthShell title="First-time setup" subtitle="Create the administrator account.">
      <SetupForm />
    </AuthShell>
  );
}
