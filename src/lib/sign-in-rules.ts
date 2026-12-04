// How strictly each role signs in. Plain data, shared by the server checks and the screens.
import type { Role } from "@/lib/session";

/** These roles reach money, salaries or everything, so a password alone is never enough. */
export const TWO_STEP_ROLES: Role[] = ["ADMIN", "HR", "ACCOUNTANT"];

export const needsTwoStep = (role: Role, requiredForAll: boolean) => requiredForAll || TWO_STEP_ROLES.includes(role);

const HOUR = 3_600_000;

/** A sign-in ends after this long without activity, and in any case after `longest`. */
export function sessionLimits(role: Role) {
  return TWO_STEP_ROLES.includes(role) ? { idle: HOUR, longest: 12 * HOUR } : { idle: 72 * HOUR, longest: 7 * 24 * HOUR };
}
