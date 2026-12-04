import "server-only";

import bcrypt from "bcryptjs";

const ROUNDS = 12;

export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);

export const checkPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

/** True for passwords stored with less work than we use now; re-hash them at the next sign-in. */
export const isWeakHash = (hash: string) => bcrypt.getRounds(hash) < ROUNDS;

let stand: Promise<string> | null = null;

/** Takes as long as a real check, so the time taken doesn't reveal whether an account exists. */
export async function checkAgainstNobody(password: string) {
  stand ??= hashPassword("no-such-account");
  await checkPassword(password, await stand);
  return false;
}
