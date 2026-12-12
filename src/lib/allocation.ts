import "server-only";

import { CLIENT_ROLES, type JobRole, type Service } from "@/lib/agency";
import { monthKey } from "@/lib/content";
import { dateOnly } from "@/lib/date";
import { deliverableProgress } from "@/lib/deliverables";
import { prisma } from "@/lib/prisma";

export const SHORT_ROLE: Record<string, string> = {
  BRAND_STRATEGIST: "Strategist",
  GRAPHIC_DESIGNER: "Designer",
  VIDEO_EDITOR: "Video editor",
  WEB_DEVELOPER: "Web developer",
  SEO_ADS_MANAGER: "SEO & ads",
  PRODUCTION_HEAD: "Production head",
  PHOTOGRAPHER: "Photographer",
  CINEMATOGRAPHER: "Cinematographer",
};

/** The people each service can't run without. Anything listed here and empty is flagged as a gap. */
const NEEDS: Record<Service, JobRole[]> = {
  SOCIAL_MEDIA: ["BRAND_STRATEGIST", "GRAPHIC_DESIGNER", "VIDEO_EDITOR"],
  ADS: ["SEO_ADS_MANAGER"],
  SEO: ["SEO_ADS_MANAGER"],
  WEBSITE: ["WEB_DEVELOPER"],
  PRODUCTION: ["PRODUCTION_HEAD"],
  BRANDING: ["BRAND_STRATEGIST", "GRAPHIC_DESIGNER"],
};

type Person = { id: string; firstName: string; lastName: string };
export const fullName = (p: Person) => `${p.firstName} ${p.lastName}`;

/** Every client with who is on it, what is missing, and how this month's delivery is going. */
export async function allocationSheet(status: string, { fees = false } = {}) {
  const [clients, progress] = await Promise.all([
    prisma.client.findMany({
      where: status === "ALL" ? {} : { status },
      include: { services: true, teamLeader: true, accountManager: true, allocations: { include: { employee: true } } },
      orderBy: { name: "asc" },
    }),
    deliverableProgress(monthKey(dateOnly())),
  ]);
  return clients.map((c) => {
    const services = c.services.map((s) => s.service as Service);
    const team = Object.fromEntries(CLIENT_ROLES.map((role) => [role, c.allocations.filter((a) => a.jobRole === role && a.employee.status !== "EXITED").map((a) => a.employee)]));
    const leader = c.teamLeader && c.teamLeader.status !== "EXITED" ? c.teamLeader : null;
    const needed = new Set(services.flatMap((s) => NEEDS[s] ?? []));
    const gaps = [...(leader ? [] : ["TEAM_LEADER"]), ...CLIENT_ROLES.filter((r) => needed.has(r) && !team[r].length), ...(services.length ? [] : ["SERVICES"])];
    const rows = progress.filter((p) => p.clientId === c.id);
    const promised = rows.reduce((s, p) => s + p.monthly, 0);
    return {
      id: c.id,
      name: c.name,
      status: c.status,
      // Retainers are for admins; everyone else gets the sheet without them.
      fee: fees ? c.monthlyFee : null,
      services,
      leader,
      accountManager: c.accountManager,
      team,
      needed,
      gaps,
      promised,
      delivered: rows.reduce((s, p) => s + Math.min(p.done, p.monthly), 0),
    };
  });
}

export type SheetRow = Awaited<ReturnType<typeof allocationSheet>>[number];

/** The same sheet turned round: what each person is carrying. */
export async function workload(rows: SheetRow[]) {
  const people = await prisma.employee.findMany({
    where: { status: { not: "EXITED" } },
    include: { taskAssignments: { where: { task: { status: { not: "DONE" } } }, select: { taskId: true } } },
    orderBy: { firstName: "asc" },
  });
  return people
    .map((p) => {
      const on = rows.flatMap((c) => {
        const roles = [...(c.leader?.id === p.id ? ["Team leader"] : []), ...(c.accountManager?.id === p.id ? ["Account manager"] : []), ...CLIENT_ROLES.filter((r) => c.team[r].some((e) => e.id === p.id)).map((r) => SHORT_ROLE[r])];
        return roles.length ? [{ id: c.id, name: c.name, roles }] : [];
      });
      return { id: p.id, name: fullName(p), designation: p.designation, jobRole: p.jobRole, clients: on, leads: rows.filter((c) => c.leader?.id === p.id).length, openTasks: p.taskAssignments.length };
    })
    .filter((p) => p.clients.length || (p.jobRole && (CLIENT_ROLES as string[]).includes(p.jobRole)))
    .sort((a, b) => b.clients.length - a.clients.length || a.name.localeCompare(b.name));
}
