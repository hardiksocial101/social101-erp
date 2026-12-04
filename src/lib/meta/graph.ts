import "server-only";

import { createHmac } from "node:crypto";

// Reading from Meta's Graph API with the agency's own token, which lives only in the hosting
// settings. Nothing here ever writes to Meta.

export const metaReady = () => Boolean(process.env.META_ACCESS_TOKEN?.trim());

function base() {
  // A stand-in server on this computer may be used for testing; the token goes nowhere else.
  const test = process.env.META_GRAPH_URL;
  if (test && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(test)) return test;
  return "https://graph.facebook.com";
}

const version = () => process.env.META_GRAPH_VERSION || "v27.0";

export class MetaError extends Error {
  constructor(
    message: string,
    readonly code?: number
  ) {
    super(message);
  }
}

const BUSY = new Set([4, 17, 32, 613, 80000, 80001, 80002, 80003, 80004, 80005, 80006, 80008, 80014]);

/** What went wrong, in words an admin can act on. */
function explain(code: number | undefined, message: string) {
  if (code === 190) return "Meta rejected the access token. Make a new one and update META_ACCESS_TOKEN.";
  if (code !== undefined && BUSY.has(code)) return "Meta is limiting how often we can ask. Try again in an hour.";
  if (code === 10 || (code !== undefined && code >= 200 && code < 300)) return `The token isn't allowed to read this. Check its permissions and that this account is assigned to it. (${message})`;
  return `Meta answered: ${message}`;
}

type Params = Record<string, string | number | undefined>;

export async function graph<T = Record<string, unknown>>(path: string, params: Params = {}): Promise<T> {
  const token = process.env.META_ACCESS_TOKEN?.trim();
  if (!token) throw new MetaError("META_ACCESS_TOKEN isn't set in the hosting settings.");
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined) query.set(key, String(value));
  const secret = process.env.META_APP_SECRET;
  if (secret) query.set("appsecret_proof", createHmac("sha256", secret).update(token).digest("hex"));
  let response: Response;
  try {
    // The token travels in a header, so it never appears in an address that might be logged.
    response = await fetch(`${base()}/${version()}/${path}?${query}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000), cache: "no-store" });
  } catch {
    throw new MetaError("Meta couldn't be reached. Try again shortly.");
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: { message?: string; code?: number } }) | null;
  if (!body || !response.ok || body.error) throw new MetaError(explain(body?.error?.code, body?.error?.message ?? `error ${response.status}`), body?.error?.code);
  return body;
}

/** Every row of a paged list, up to a sensible ceiling. */
export async function graphList<T>(path: string, params: Params = {}, maxPages = 40) {
  const rows: T[] = [];
  let after: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const body = await graph<{ data?: T[]; paging?: { cursors?: { after?: string }; next?: string } }>(path, { ...params, after });
    rows.push(...(body.data ?? []));
    after = body.paging?.next ? body.paging.cursors?.after : undefined;
    if (!after) return rows;
  }
  throw new MetaError("Meta returned more data than expected; nothing was saved.");
}
