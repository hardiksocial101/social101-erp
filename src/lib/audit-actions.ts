// What the activity log records. Plain data, shared by the log's screen and the code that writes it.
export const ACTIONS = {
  SIGN_IN: ["Sign-in", "Signed in"],
  SIGN_IN_FAILED: ["Sign-in", "Wrong password or code"],
  SIGN_IN_BLOCKED: ["Sign-in", "Blocked after too many tries"],
  SECURITY: ["Sign-in", "Password or two-step changed"],
  PEOPLE: ["People and access", "Person added or changed"],
  ACCESS: ["People and access", "Roles or access changed"],
  ATTENDANCE: ["People and access", "Check-in or check-out corrected"],
  SALARY: ["Money", "Salaries and payroll"],
  MONEY: ["Money", "Billing, retainers and payments"],
  VIEWED: ["Data seen or taken", "Sensitive record opened"],
  DOWNLOAD: ["Data seen or taken", "File or report downloaded"],
  LOGIN_REVEALED: ["Data seen or taken", "Client login revealed"],
  CLIENT: ["Clients", "Client, team or links changed"],
  CLIENT_SAID: ["Clients", "Client answered through a link"],
  DELETED: ["Records", "Record deleted"],
  SETTINGS: ["Records", "Settings and connections"],
} as const satisfies Record<string, readonly [group: string, label: string]>;

export type Action = keyof typeof ACTIONS;
export const ACTION_GROUPS = [...new Set(Object.values(ACTIONS).map(([group]) => group))];
export const actionsIn = (group: string) => (Object.keys(ACTIONS) as Action[]).filter((a) => ACTIONS[a][0] === group);
