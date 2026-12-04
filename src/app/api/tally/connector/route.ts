import { readFile } from "node:fs/promises";
import path from "node:path";
import { moduleAccount } from "@/lib/access";

// The connector script, with this app's address filled in. It holds no secret.
export async function GET() {
  if (!(await moduleAccount("finance"))) return new Response("Not found", { status: 404 });
  const script = await readFile(path.join(process.cwd(), "integrations/tally/social101-tally.ps1"), "utf8");
  // Behind the host's proxy the request doesn't show the public address, so only APP_URL overrides it.
  const origin = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  return new Response(/^https?:\/\/[\w.:-]+$/.test(origin) ? script.replace("https://app.social101.in", origin) : script, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": 'attachment; filename="social101-tally.ps1"', "Cache-Control": "no-store" },
  });
}
