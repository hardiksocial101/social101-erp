import { LoginForm } from "@/components/auth/login-form";
import { googleReady } from "@/lib/google-sign-in";

const NOTICES: Record<string, string> = {
  "google-off": "Google sign-in isn't set up yet. Use your password.",
  "google-cancelled": "Google sign-in was cancelled.",
  "google-failed": "Google sign-in didn't go through. Try again, or use your password.",
  "google-busy": "Too many attempts. Wait 15 minutes and try again.",
  "google-unknown": "That Google account isn't linked to anyone here. Use the email address your account was made with, or ask HR.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <LoginForm google={googleReady()} notice={error ? NOTICES[error] : undefined} />;
}
