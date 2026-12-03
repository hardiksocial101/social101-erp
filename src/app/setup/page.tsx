import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { SetupForm } from "./setup-form";

// One-time page for an empty installation: it disappears once any account exists.
export default async function SetupPage() {
  await connection();
  if (!process.env.SETUP_TOKEN || (await prisma.user.count()) > 0) notFound();

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-8">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">First-time setup</CardTitle>
          <CardDescription>Create the administrator account</CardDescription>
        </CardHeader>
        <CardContent>
          <SetupForm />
        </CardContent>
      </Card>
    </div>
  );
}
