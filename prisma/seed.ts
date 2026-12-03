import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { dateOnly } from "../src/lib/date";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

const YEAR = 2026;
const DEMO_PASSWORD = "password123";

async function main() {
  await prisma.companySettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      name: "Social101",
      currency: "INR",
      fiscalYearStart: 4,
    },
  });

  const leaveTypes = await Promise.all(
    [
      { name: "Casual Leave", code: "CL", defaultDaysPerYear: 12, isPaid: true },
      { name: "Sick Leave", code: "SL", defaultDaysPerYear: 8, isPaid: true },
      { name: "Earned Leave", code: "EL", defaultDaysPerYear: 15, isPaid: true },
    ].map((lt) =>
      prisma.leaveType.upsert({
        where: { code: lt.code },
        update: {},
        create: lt,
      })
    )
  );

  // Approximate 2026 Indian public holidays — placeholders, confirm/edit via the Holiday Calendar admin page.
  await Promise.all(
    [
      { name: "Republic Day", date: "2026-01-26" },
      { name: "Holi", date: "2026-03-04" },
      { name: "Good Friday", date: "2026-04-03" },
      { name: "Independence Day", date: "2026-08-15" },
      { name: "Gandhi Jayanti", date: "2026-10-02" },
      { name: "Diwali", date: "2026-11-08" },
      { name: "Christmas", date: "2026-12-25" },
    ].map((h) =>
      prisma.holiday.upsert({
        where: { name_date: { name: h.name, date: new Date(h.date) } },
        update: {},
        create: { name: h.name, date: new Date(h.date) },
      })
    )
  );

  const departmentNames = [
    "Client Servicing",
    "Creative & Design",
    "Content",
    "Performance Marketing",
    "Social Media",
    "HR & Admin",
  ];
  const departments: Record<string, { id: string }> = {};
  for (const name of departmentNames) {
    departments[name] = await prisma.department.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  type SeedEmployee = {
    email: string;
    role: "ADMIN" | "HR" | "MANAGER" | "EMPLOYEE";
    employeeCode: string;
    firstName: string;
    lastName: string;
    designation: string;
    department: string;
    managerCode?: string;
    dateOfJoining: string;
  };

  const seedEmployees: SeedEmployee[] = [
    {
      email: "hardik@social101.in",
      role: "ADMIN",
      employeeCode: "EMP001",
      firstName: "Hardik",
      lastName: "Dawar",
      designation: "Founder & CEO",
      department: "HR & Admin",
      dateOfJoining: "2020-01-01",
    },
    {
      email: "priya.hr@social101.in",
      role: "HR",
      employeeCode: "EMP002",
      firstName: "Priya",
      lastName: "Sharma",
      designation: "HR Manager",
      department: "HR & Admin",
      managerCode: "EMP001",
      dateOfJoining: "2021-03-15",
    },
    {
      email: "rahul.cs@social101.in",
      role: "MANAGER",
      employeeCode: "EMP003",
      firstName: "Rahul",
      lastName: "Mehta",
      designation: "Client Servicing Lead",
      department: "Client Servicing",
      managerCode: "EMP001",
      dateOfJoining: "2021-06-01",
    },
    {
      email: "ananya.design@social101.in",
      role: "MANAGER",
      employeeCode: "EMP004",
      firstName: "Ananya",
      lastName: "Iyer",
      designation: "Creative Director",
      department: "Creative & Design",
      managerCode: "EMP001",
      dateOfJoining: "2021-09-10",
    },
    {
      email: "vikram.content@social101.in",
      role: "EMPLOYEE",
      employeeCode: "EMP005",
      firstName: "Vikram",
      lastName: "Rao",
      designation: "Content Strategist",
      department: "Content",
      managerCode: "EMP003",
      dateOfJoining: "2022-02-01",
    },
    {
      email: "sneha.design@social101.in",
      role: "EMPLOYEE",
      employeeCode: "EMP006",
      firstName: "Sneha",
      lastName: "Kulkarni",
      designation: "Graphic Designer",
      department: "Creative & Design",
      managerCode: "EMP004",
      dateOfJoining: "2022-07-18",
    },
    {
      email: "arjun.paid@social101.in",
      role: "EMPLOYEE",
      employeeCode: "EMP007",
      firstName: "Arjun",
      lastName: "Nair",
      designation: "Performance Marketing Executive",
      department: "Performance Marketing",
      managerCode: "EMP003",
      dateOfJoining: "2023-01-09",
    },
    {
      email: "meera.social@social101.in",
      role: "EMPLOYEE",
      employeeCode: "EMP008",
      firstName: "Meera",
      lastName: "Pillai",
      designation: "Social Media Executive",
      department: "Social Media",
      managerCode: "EMP004",
      dateOfJoining: "2023-05-22",
    },
  ];

  const employeeIdByCode: Record<string, string> = {};

  // First pass: create users + employees without manager links (self-referencing FK)
  for (const se of seedEmployees) {
    const user = await prisma.user.upsert({
      where: { email: se.email },
      update: {},
      create: {
        email: se.email,
        passwordHash,
        role: se.role,
      },
    });

    const employee = await prisma.employee.upsert({
      where: { employeeCode: se.employeeCode },
      update: {},
      create: {
        userId: user.id,
        employeeCode: se.employeeCode,
        firstName: se.firstName,
        lastName: se.lastName,
        designation: se.designation,
        departmentId: departments[se.department].id,
        dateOfJoining: new Date(se.dateOfJoining),
      },
    });

    employeeIdByCode[se.employeeCode] = employee.id;
  }

  // Second pass: wire up managers now that all employees exist
  for (const se of seedEmployees) {
    if (!se.managerCode) continue;
    await prisma.employee.update({
      where: { id: employeeIdByCode[se.employeeCode] },
      data: { managerId: employeeIdByCode[se.managerCode] },
    });
  }

  // Department heads
  await prisma.department.update({
    where: { name: "HR & Admin" },
    data: { headId: employeeIdByCode["EMP001"] },
  });
  await prisma.department.update({
    where: { name: "Client Servicing" },
    data: { headId: employeeIdByCode["EMP003"] },
  });
  await prisma.department.update({
    where: { name: "Creative & Design" },
    data: { headId: employeeIdByCode["EMP004"] },
  });

  // Leave balances for every employee x leave type for the seed year
  for (const employeeId of Object.values(employeeIdByCode)) {
    for (const lt of leaveTypes) {
      await prisma.leaveBalance.upsert({
        where: {
          employeeId_leaveTypeId_year: {
            employeeId,
            leaveTypeId: lt.id,
            year: YEAR,
          },
        },
        update: {},
        create: {
          employeeId,
          leaveTypeId: lt.id,
          year: YEAR,
          allocated: lt.defaultDaysPerYear,
        },
      });
    }
  }

  // A couple of pending leave requests to demo the approval workflow (idempotent: skip if already seeded)
  const clLeaveType = leaveTypes.find((lt) => lt.code === "CL")!;
  const slLeaveType = leaveTypes.find((lt) => lt.code === "SL")!;

  const demoLeaveRequests = [
    {
      employeeId: employeeIdByCode["EMP005"],
      leaveTypeId: clLeaveType.id,
      startDate: new Date("2026-08-10"),
      endDate: new Date("2026-08-11"),
      days: 2,
      reason: "Family function",
      status: "PENDING" as const,
    },
    {
      employeeId: employeeIdByCode["EMP007"],
      leaveTypeId: slLeaveType.id,
      startDate: new Date("2026-08-05"),
      endDate: new Date("2026-08-05"),
      days: 1,
      reason: "Fever",
      status: "PENDING" as const,
    },
  ];

  for (const data of demoLeaveRequests) {
    const existing = await prisma.leaveRequest.findFirst({
      where: { employeeId: data.employeeId, leaveTypeId: data.leaveTypeId, startDate: data.startDate },
    });
    if (!existing) {
      await prisma.leaveRequest.create({ data });
    }
  }

  // Demo daily/weekly reporting data for one employee (shows the compliant path;
  // everyone else will naturally demonstrate the auto-absent-if-missed sweep on first load).
  const demoTodoDate = new Date("2026-07-31");
  const existingDemoTodoList = await prisma.dailyTodoList.findUnique({
    where: { employeeId_date: { employeeId: employeeIdByCode["EMP005"], date: demoTodoDate } },
  });
  if (!existingDemoTodoList) {
    await prisma.dailyTodoList.create({
      data: {
        employeeId: employeeIdByCode["EMP005"],
        date: demoTodoDate,
        submittedAt: new Date("2026-07-31T09:00:00Z"),
        items: {
          create: [
            { description: "Draft blog post for client X", completed: true, order: 0 },
            { description: "Review content calendar for August", completed: true, order: 1 },
            { description: "Sync with design on campaign assets", completed: false, order: 2 },
          ],
        },
      },
    });
  }

  await prisma.dailyWorkReport.upsert({
    where: { employeeId_date: { employeeId: employeeIdByCode["EMP005"], date: demoTodoDate } },
    update: {},
    create: {
      employeeId: employeeIdByCode["EMP005"],
      date: demoTodoDate,
      summary: "Finished the client X blog draft and reviewed the August content calendar. Design sync pushed to Monday.",
      blockers: "Waiting on design team for campaign assets.",
    },
  });

  await prisma.weeklyWorkReport.upsert({
    where: {
      employeeId_weekStartDate: { employeeId: employeeIdByCode["EMP005"], weekStartDate: new Date("2026-07-27") },
    },
    update: {},
    create: {
      employeeId: employeeIdByCode["EMP005"],
      weekStartDate: new Date("2026-07-27"),
      weekEndDate: new Date("2026-08-01"),
      summary: "Shipped the client X blog post, planned August content calendar, kicked off a new campaign brief.",
      submittedAt: new Date("2026-08-01T17:00:00Z"),
    },
  });

  // Demo clients, projects and tasks (idempotent: matched by name). Task dates are relative to seed time
  // so the dashboard always has overdue / due-today / upcoming examples.
  const todayDate = dateOnly();
  const daysFromToday = (n: number | null) => {
    if (n === null) return null;
    const d = new Date(todayDate);
    d.setUTCDate(d.getUTCDate() + n);
    return d;
  };

  const demoClients = [
    {
      name: "Bloom Skincare",
      industry: "D2C Beauty",
      manager: "EMP003",
      contact: { name: "Neha Kapoor", email: "neha@bloomskincare.example", phone: "+91 98100 00001" },
      projects: [
        {
          name: "Q4 Social Media Management",
          owner: "EMP003",
          members: ["EMP004", "EMP005", "EMP006", "EMP008"],
          tasks: [
            { title: "Finalise November content calendar", assignees: ["EMP005"], due: -2, priority: "HIGH", status: "IN_PROGRESS" },
            { title: "Design Instagram carousel set (6 slides)", assignees: ["EMP006"], due: 0, priority: "HIGH", status: "TODO" },
            { title: "Write captions for week 3 posts", assignees: ["EMP005", "EMP008"], due: 2, priority: "MEDIUM", status: "TODO" },
            { title: "Send creatives to client for approval", assignees: ["EMP003"], due: 1, priority: "URGENT", status: "REVIEW" },
            { title: "Monthly performance report", assignees: ["EMP008"], due: 7, priority: "MEDIUM", status: "TODO" },
            { title: "Set up brand hashtag tracking", assignees: ["EMP008"], due: null, priority: "LOW", status: "DONE" },
          ],
        },
        {
          name: "Diwali Campaign",
          owner: "EMP004",
          members: ["EMP003", "EMP006", "EMP007"],
          tasks: [
            { title: "Campaign concept deck", assignees: ["EMP004"], due: -4, priority: "HIGH", status: "DONE" },
            { title: "Festive offer creatives", assignees: ["EMP006"], due: 3, priority: "HIGH", status: "IN_PROGRESS" },
            { title: "Meta ads budget plan", assignees: ["EMP007"], due: 0, priority: "URGENT", status: "TODO" },
          ],
        },
      ],
    },
    {
      name: "Urban Eats",
      industry: "Food & Beverage",
      manager: "EMP003",
      contact: { name: "Rohan Desai", email: "rohan@urbaneats.example", phone: "+91 98100 00002" },
      projects: [
        {
          name: "Brand Refresh",
          owner: "EMP004",
          members: ["EMP005", "EMP006"],
          tasks: [
            { title: "Moodboard and logo directions", assignees: ["EMP006"], due: -1, priority: "HIGH", status: "IN_PROGRESS" },
            { title: "Tone-of-voice guide", assignees: ["EMP005"], due: 5, priority: "MEDIUM", status: "TODO" },
          ],
        },
      ],
    },
    {
      name: "TechNova Systems",
      industry: "B2B SaaS",
      manager: "EMP004",
      contact: { name: "Priyanka Rao", email: "priyanka@technova.example", phone: "+91 98100 00003" },
      projects: [
        {
          name: "LinkedIn Lead Gen",
          owner: "EMP003",
          members: ["EMP005", "EMP007"],
          tasks: [
            { title: "Ad copy variants for webinar promo", assignees: ["EMP005"], due: 0, priority: "MEDIUM", status: "TODO" },
            { title: "Landing page audit", assignees: ["EMP007"], due: 4, priority: "LOW", status: "TODO" },
            { title: "Weekly lead quality review", assignees: ["EMP007"], due: -3, priority: "MEDIUM", status: "TODO" },
          ],
        },
      ],
    },
  ];

  for (const dc of demoClients) {
    let client = await prisma.client.findFirst({ where: { name: dc.name } });
    if (!client) {
      client = await prisma.client.create({
        data: {
          name: dc.name,
          industry: dc.industry,
          accountManagerId: employeeIdByCode[dc.manager],
          startDate: new Date("2026-01-15"),
          contacts: { create: { ...dc.contact, role: "Marketing Head", isPrimary: true } },
        },
      });
    }

    for (const dp of dc.projects) {
      let project = await prisma.project.findFirst({ where: { clientId: client.id, name: dp.name } });
      if (!project) {
        const memberCodes = Array.from(new Set([dp.owner, ...dp.members]));
        project = await prisma.project.create({
          data: {
            clientId: client.id,
            name: dp.name,
            ownerId: employeeIdByCode[dp.owner],
            status: "ACTIVE",
            dueDate: daysFromToday(30),
            members: { create: memberCodes.map((c) => ({ employeeId: employeeIdByCode[c] })) },
          },
        });
      }

      for (const dt of dp.tasks) {
        const existingTask = await prisma.task.findFirst({ where: { projectId: project.id, title: dt.title } });
        if (existingTask) continue;
        await prisma.task.create({
          data: {
            projectId: project.id,
            title: dt.title,
            priority: dt.priority,
            status: dt.status,
            dueDate: daysFromToday(dt.due),
            completedAt: dt.status === "DONE" ? new Date() : null,
            createdById: employeeIdByCode[dp.owner],
            assignees: { create: dt.assignees.map((c) => ({ employeeId: employeeIdByCode[c] })) },
          },
        });
      }
    }
  }

  console.log("Seed complete.");
  console.log(`Demo login password for all seeded users: ${DEMO_PASSWORD}`);
  console.log("Admin login: hardik@social101.in");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
