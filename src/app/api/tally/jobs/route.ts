import { refuseConnector } from "@/lib/tally-api";
import { syncRange } from "@/lib/tally-sync";
import { tallyRequests } from "@/lib/tally-xml";

// The connector asks what to fetch from Tally. The requests only read.
export async function GET(request: Request) {
  const refused = await refuseConnector(request);
  if (refused) return refused;
  const { from, to, company } = await syncRange();
  return Response.json({ requests: tallyRequests(from, to, company) }, { headers: { "Cache-Control": "no-store" } });
}
