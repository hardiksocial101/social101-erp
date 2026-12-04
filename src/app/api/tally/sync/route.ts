import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { readLimited } from "@/lib/read-body";
import { refuseConnector } from "@/lib/tally-api";
import { applyTally, syncRange } from "@/lib/tally-sync";
import { decodeTally, readTally, type TallyData } from "@/lib/tally-xml";

const LIMIT = 30_000_000;

async function fail(error: string) {
  await prisma.companySettings.update({ where: { id: "singleton" }, data: { tallySyncNote: `Last attempt failed: ${error}`.slice(0, 1000) } });
  return Response.json({ error }, { status: 422 });
}

function reply(encoded: unknown): TallyData | { error: string } {
  if (typeof encoded !== "string" || !encoded) return { error: "Tally sent no reply." };
  return readTally(decodeTally(Buffer.from(encoded, "base64")));
}

// What Tally answered, as the connector received it.
export async function POST(request: Request) {
  const refused = await refuseConnector(request);
  if (refused) return refused;
  const bytes = await readLimited(request, LIMIT);
  if (!bytes) return fail("The reply from Tally is too large. Choose a later start date under Tally sync.");
  const text = bytes.toString("utf8");
  let body: { ledgers?: unknown; vouchers?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const ledgers = reply(body.ledgers);
  if ("error" in ledgers || !ledgers.ledgers.length) return fail("error" in ledgers ? ledgers.error : "Tally listed no ledgers. Is the company open?");
  const vouchers = reply(body.vouchers);
  if ("error" in vouchers && vouchers.error.startsWith("Tally")) return fail(vouchers.error);
  const range = await syncRange();
  const message = await applyTally({ ledgers: ledgers.ledgers, vouchers: "error" in vouchers ? [] : vouchers.vouchers }, range, true);
  revalidatePath("/tally");
  return Response.json({ message });
}
