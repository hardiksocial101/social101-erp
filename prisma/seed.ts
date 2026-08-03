import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";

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
