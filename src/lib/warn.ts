import "server-only";

import { allowAttempt } from "@/lib/login-throttle";
import { notify } from "@/lib/notify";

/** Tells these people about a problem once in each throttle window, however often it recurs. */
export async function warnOnce(key: string, to: string[], title: string, link: string) {
  if (await allowAttempt([{ key: `warned:${key}`, limit: 1 }])) await notify(to, { type: "SECURITY", title, link });
}
