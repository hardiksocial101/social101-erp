import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import { canSignIn } from "@/lib/account";
import { record } from "@/lib/audit";
import { googleEmail } from "@/lib/google-sign-in";
import { allowAttempt, clientIp } from "@/lib/login-throttle";
import { prisma } from "@/lib/prisma";
import { continueSignIn } from "@/lib/sign-in";

// Google sends people back here. Only an existing, active staff account with the same email
// address gets in, and it then meets the same two-step rules as a password sign-in.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (params.get("error")) redirect("/login?error=google-cancelled");

  const ip = (await clientIp()).slice(0, 45);
  if (!(await allowAttempt([{ key: `google-ip:${ip}`, limit: 30 }]))) redirect("/login?error=google-busy");

  const email = await googleEmail(params);
  if (!email) redirect("/login?error=google-failed");

  const user =
    (await prisma.user.findUnique({ where: { email }, include: { employee: true } })) ??
    (await prisma.user.findUnique({ where: { email: email.toLowerCase() }, include: { employee: true } }));
  if (!user?.employee || !canSignIn(user)) {
    if (user) await record({ name: user.email }, "SIGN_IN_FAILED", "Google sign-in to an inactive account");
    redirect("/login?error=google-unknown");
  }
  return continueSignIn(user);
}
