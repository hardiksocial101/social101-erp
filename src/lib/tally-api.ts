import "server-only";

import { allowAttempt, clientIp } from "@/lib/login-throttle";
import { validTallyKey } from "@/lib/tally-sync";

/** For the connector's routes. Answers with a refusal, or null to carry on. Wrong keys are rationed. */
export async function refuseConnector(request: Request) {
  if (await validTallyKey(request.headers.get("authorization"))) return null;
  const ip = (await clientIp()).slice(0, 45);
  const slow = !(await allowAttempt([{ key: `tally:${ip}`, limit: 20 }]));
  return Response.json({ error: slow ? "Too many wrong keys. Try again later." : "That key is not valid." }, { status: slow ? 429 : 401 });
}
