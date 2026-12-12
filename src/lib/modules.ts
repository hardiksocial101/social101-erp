// Who can open what. Plain data, shared by the server checks, the menu and the settings screen.
import type { Role } from "@/lib/session";

export const ROLES = ["ADMIN", "HR", "MANAGER", "EMPLOYEE", "ACCOUNTANT", "BD_EXECUTIVE"] as const satisfies readonly Role[];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  HR: "HR",
  MANAGER: "Manager",
  EMPLOYEE: "Team member",
  ACCOUNTANT: "Accountant",
  BD_EXECUTIVE: "BD Executive",
};

/** Admins can always open everything, so only these have switches. */
export const ADJUSTABLE_ROLES = ROLES.filter((r) => r !== "ADMIN");

/** Giving or removing these, or changing their sign-in details, is for admins alone. */
export const PROTECTED_ROLES: Role[] = ["ADMIN", "HR", "ACCOUNTANT", "BD_EXECUTIVE"];

const EVERYONE: Role[] = ["HR", "MANAGER", "EMPLOYEE", "ACCOUNTANT", "BD_EXECUTIVE"];
const DELIVERY: Role[] = ["MANAGER", "EMPLOYEE"];

export const MODULE_GROUPS = ["Communication", "Client work", "People", "Insights"] as const;

type Module = { label: string; group: (typeof MODULE_GROUPS)[number]; hint: string; defaults: Role[] };

/** Modules an admin can switch on or off for each role. */
export const MODULES = {
  chat: { label: "Chat and AI assistant", group: "Communication", hint: "Channels, direct messages, polls", defaults: EVERYONE },
  calendar: { label: "Calendar", group: "Communication", hint: "Meetings and meeting notes", defaults: EVERYONE },
  reminders: { label: "Reminders", group: "Communication", hint: "Personal and assigned reminders", defaults: EVERYONE },
  support: { label: "Support", group: "Communication", hint: "Staff tickets, and client tickets sent to them", defaults: EVERYONE },

  tasks: { label: "Tasks", group: "Client work", hint: "My tasks and task search", defaults: EVERYONE },
  workload: { label: "Workload", group: "Client work", hint: "Who has room for more, from task estimates and working hours", defaults: ["HR", "MANAGER", "EMPLOYEE"] },
  projects: { label: "Projects", group: "Client work", hint: "Project boards", defaults: DELIVERY },
  clients: { label: "Clients", group: "Client work", hint: "Hub, brand kit, websites, SEO, for the person's own clients", defaults: EVERYONE },
  deliverables: { label: "Deliverables", group: "Client work", hint: "Monthly promises and progress", defaults: DELIVERY },
  content: { label: "Content", group: "Client work", hint: "Content calendar and approvals", defaults: DELIVERY },
  requests: { label: "Requests", group: "Client work", hint: "Design, video and copy requests", defaults: DELIVERY },
  shoots: { label: "Shoots", group: "Client work", hint: "Shoot planner. Costs are for the production head and accounts", defaults: ["MANAGER", "EMPLOYEE", "ACCOUNTANT"] },
  ads: { label: "Ads desk", group: "Client work", hint: "Client campaigns, ad budgets and results", defaults: DELIVERY },
  ideas: { label: "Ideaboard", group: "Client work", hint: "Ideas and votes", defaults: ["HR", "MANAGER", "EMPLOYEE", "BD_EXECUTIVE"] },
  festivals: { label: "Festivals and days", group: "Client work", hint: "Topical content dates", defaults: ["HR", "MANAGER", "EMPLOYEE", "BD_EXECUTIVE"] },
  "client-reports": { label: "Client reports", group: "Client work", hint: "Weekly and monthly reports", defaults: DELIVERY },

  employees: { label: "Employee directory", group: "People", hint: "Team profiles. Adding and editing stays with HR", defaults: EVERYONE },
  availability: { label: "Who's away", group: "People", hint: "Approved leave, for planning", defaults: EVERYONE },
  learning: { label: "Learning", group: "People", hint: "Onboarding modules, SOPs and videos", defaults: EVERYONE },
  resources: { label: "Team links", group: "People", hint: "Important links", defaults: EVERYONE },
  reimbursements: { label: "Reimbursement claims", group: "People", hint: "Claim own expenses. Approval is for HR and accounts", defaults: EVERYONE },
  payments: { label: "Vendor requests", group: "People", hint: "Ask accounts to pay a vendor. Others' requests stay with accounts", defaults: EVERYONE },
  appraisals: { label: "Appraisals", group: "People", hint: "Own appraisal and thank-yous", defaults: EVERYONE },
  assets: { label: "Company assets", group: "People", hint: "Equipment, who holds it, requests and returns. Handing out and taking back stays with HR", defaults: EVERYONE },
  hiring: { label: "Hiring", group: "People", hint: "Openings, candidates and resumes", defaults: ["HR"] },

  kpis: { label: "KPIs", group: "Insights", hint: "Company and client KPIs", defaults: EVERYONE },
  exports: { label: "Downloads", group: "Insights", hint: "Spreadsheets, limited to what the role may see", defaults: EVERYONE },
  productivity: { label: "Productivity", group: "Insights", hint: "Own scores, and the team's for managers", defaults: ["HR", "MANAGER", "EMPLOYEE", "BD_EXECUTIVE"] },
} satisfies Record<string, Module>;

/** Rules that are part of the product and have no switch. */
export const FIXED = {
  leads: { label: "Leads and sales reports", roles: ["ADMIN", "BD_EXECUTIVE"], hint: "Every enquiry, pipeline value and marketing spend" },
  finance: { label: "Retainers, billing and payments", roles: ["ADMIN", "ACCOUNTANT"], hint: "Client fees, invoices, ledgers, client portal logins, vendor payments, cash register" },
  payroll: { label: "Payroll and reimbursement approval", roles: ["ADMIN", "HR", "ACCOUNTANT"], hint: "Salary structures, payroll runs, everyone's payslips, claims and receipts" },
  allocation: { label: "Client allocation", roles: ["ADMIN", "MANAGER"], hint: "Who is on every client, and what is missing. Retainers on it are for admins only" },
} satisfies Record<string, { label: string; roles: Role[]; hint: string }>;

/** Narrower rules inside a module, listed in settings beside the ones above. */
export const OTHER_RULES = [
  { label: "Client records", who: "The client's team, managers and admins", hint: "Managers see every client, but not its retainer or billing. Accountants open any client's billing. A task, post, request or shoot given to someone stays visible to them" },
  { label: "Saved client logins", who: "The client's brand strategist and admins", hint: "Seeing, adding and removing" },
  { label: "Two-step sign-in", who: "Compulsory for Admin, HR and Accountant", hint: "Their sign-in also ends after an hour without activity" },
  { label: "Giving the Admin, HR, Accountant or BD Executive role", who: "Admin only", hint: "Including changing those people's email or password" },
  { label: "Approving a retainer", who: "Admin only", hint: "A retainer the accountant enters applies only once an admin approves it" },
  { label: "Shoot costs", who: "Admin, Accountant and the production head", hint: "Seeing, adding and removing costs on a shoot" },
];

export type AdjustableKey = keyof typeof MODULES;
export type ModuleKey = AdjustableKey | keyof typeof FIXED;
export const ADJUSTABLE_KEYS = Object.keys(MODULES) as AdjustableKey[];

/** What an admin has changed from the standard allocation, per role. */
export type AccessChanges = Partial<Record<Role, Partial<Record<AdjustableKey, boolean>>>>;

export function readChanges(json: string | null | undefined): AccessChanges {
  try {
    const value: unknown = JSON.parse(json || "{}");
    return value && typeof value === "object" ? (value as AccessChanges) : {};
  } catch {
    return {};
  }
}

export function roleCan(role: Role, key: ModuleKey, changes: AccessChanges): boolean {
  if (key in FIXED) return (FIXED[key as keyof typeof FIXED].roles as Role[]).includes(role);
  if (role === "ADMIN") return true;
  const changed = changes[role]?.[key as AdjustableKey];
  return typeof changed === "boolean" ? changed : (MODULES[key as AdjustableKey].defaults as Role[]).includes(role);
}

export const isFinanceRole = (role: Role) => (FIXED.finance.roles as Role[]).includes(role);
export const isPayrollRole = (role: Role) => (FIXED.payroll.roles as Role[]).includes(role);
export const isLeadsRole = (role: Role) => (FIXED.leads.roles as Role[]).includes(role);
