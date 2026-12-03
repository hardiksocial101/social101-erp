import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/account";
import { deleteSession, getSession } from "@/lib/session";

// Pages cannot delete cookies, so a session for a deactivated account is cleared here.
export async function GET() {
  const session = await getSession();
  // A link to this address must not be able to sign out someone whose account is fine.
  if (session?.userId && (await currentAccount(session.userId))) redirect("/dashboard");

  await deleteSession();
  redirect("/login");
}
