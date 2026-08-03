-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "lastWeeklyPenaltyCheck" DATETIME;

-- CreateTable
CREATE TABLE "DailyTodoList" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "submittedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DailyTodoList_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyTodoItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "todoListId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "DailyTodoItem_todoListId_fkey" FOREIGN KEY ("todoListId") REFERENCES "DailyTodoList" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyWorkReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "summary" TEXT NOT NULL,
    "blockers" TEXT,
    "generatedByAI" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DailyWorkReport_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WeeklyWorkReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "weekStartDate" DATETIME NOT NULL,
    "weekEndDate" DATETIME NOT NULL,
    "summary" TEXT NOT NULL,
    "generatedByAI" BOOLEAN NOT NULL DEFAULT false,
    "submittedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WeeklyWorkReport_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "DailyTodoList_date_idx" ON "DailyTodoList"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyTodoList_employeeId_date_key" ON "DailyTodoList"("employeeId", "date");

-- CreateIndex
CREATE INDEX "DailyTodoItem_todoListId_idx" ON "DailyTodoItem"("todoListId");

-- CreateIndex
CREATE INDEX "DailyWorkReport_date_idx" ON "DailyWorkReport"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyWorkReport_employeeId_date_key" ON "DailyWorkReport"("employeeId", "date");

-- CreateIndex
CREATE INDEX "WeeklyWorkReport_weekStartDate_idx" ON "WeeklyWorkReport"("weekStartDate");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyWorkReport_employeeId_weekStartDate_key" ON "WeeklyWorkReport"("employeeId", "weekStartDate");
