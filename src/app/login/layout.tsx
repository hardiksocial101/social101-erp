import { connection } from "next/server";

// Rendered for each visit, so a new release is never hidden behind the host's cached copy.
export default async function LoginLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return children;
}
