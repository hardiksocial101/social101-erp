import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { derivedKey } from "@/lib/secret-box";

// A signed note of when a public form was shown. A person takes a few seconds to fill a form in;
// a script posting straight at it has no note, or sends it back instantly.
const SOONEST = 2_000;
const LATEST = 24 * 3_600_000;

const sign = (at: string) => createHmac("sha256", derivedKey("form-ticket")).update(at).digest("base64url");

export function newFormTicket() {
  const at = String(Date.now());
  return `${at}.${sign(at)}`;
}

/** Why the ticket can't be accepted, or null if it can. */
export function formTicketProblem(ticket: unknown) {
  const [at, mac] = String(ticket ?? "").split(".");
  const expected = Buffer.from(sign(at ?? ""));
  const given = Buffer.from(mac ?? "");
  if (!at || given.length !== expected.length || !timingSafeEqual(given, expected)) return "Please reload the page and try again.";
  const age = Date.now() - Number(at);
  if (age < SOONEST) return "That was quick. Please wait a moment and send it again.";
  return age > LATEST ? "This page has been open too long. Please reload it and try again." : null;
}
