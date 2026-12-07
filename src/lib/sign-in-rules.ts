// How strictly each role signs in. Plain data, shared by the server checks and the screens.
import type { Role } from "@/lib/session";

/** These roles reach money, salaries or everything, so a password alone is never enough. */
export const TWO_STEP_ROLES: Role[] = ["ADMIN", "HR", "ACCOUNTANT"];

export const needsTwoStep = (role: Role, requiredForAll: boolean) => requiredForAll || TWO_STEP_ROLES.includes(role);

const DAY = 86_400_000;

/**
 * A sign-in stays until the person signs out, or goes this long without using the app on that
 * device. Same for every role: two-step sign-in still guards each new sign-in, and the account
 * page can sign out every other device.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept so a role can be given its own limit again
export function sessionLimits(role: Role) {
  return { idle: 30 * DAY, longest: 365 * DAY };
}
