import { redirect } from "next/navigation";
import { googleReady, googleStartUrl } from "@/lib/google-sign-in";

// The "Sign in with Google" button lands here and is sent on to Google.
export async function GET() {
  if (!googleReady()) redirect("/login?error=google-off");
  redirect(await googleStartUrl());
}
