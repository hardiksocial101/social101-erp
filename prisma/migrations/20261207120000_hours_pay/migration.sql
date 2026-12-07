-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "leaveFrom" TEXT;

-- AlterTable
ALTER TABLE "AttendanceRecord" ADD COLUMN "lastActiveAt" DATETIME;

-- CreateTable
CREATE TABLE "LeaveAllowance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "monthlyDays" REAL NOT NULL,
    CONSTRAINT "LeaveAllowance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LeaveAllowance_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_LeaveType" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "defaultDaysPerYear" INTEGER NOT NULL,
    "isPaid" BOOLEAN NOT NULL DEFAULT true,
    "monthlyDays" REAL NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "new_LeaveType" ("code", "defaultDaysPerYear", "id", "isPaid", "name") SELECT "code", "defaultDaysPerYear", "id", "isPaid", "name" FROM "LeaveType";
DROP TABLE "LeaveType";
ALTER TABLE "new_LeaveType" RENAME TO "LeaveType";
CREATE UNIQUE INDEX "LeaveType_name_key" ON "LeaveType"("name");
CREATE UNIQUE INDEX "LeaveType_code_key" ON "LeaveType"("code");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "LeaveAllowance_leaveTypeId_idx" ON "LeaveAllowance"("leaveTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "LeaveAllowance_employeeId_leaveTypeId_key" ON "LeaveAllowance"("employeeId", "leaveTypeId");


-- Leave is now Casual and Sick only, one paid day of each a month.
UPDATE "LeaveType" SET "active" = false WHERE "code" NOT IN ('CL', 'SL');
