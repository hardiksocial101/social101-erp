-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CompanySettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "fiscalYearStart" INTEGER NOT NULL DEFAULT 4,
    "logoUrl" TEXT,
    "lastWeeklyPenaltyCheck" DATETIME,
    "pfEnabled" BOOLEAN NOT NULL DEFAULT false,
    "pfRate" REAL NOT NULL DEFAULT 12,
    "pfWageCap" REAL NOT NULL DEFAULT 15000,
    "esiEnabled" BOOLEAN NOT NULL DEFAULT false,
    "esiEmployeeRate" REAL NOT NULL DEFAULT 0.75,
    "esiEmployerRate" REAL NOT NULL DEFAULT 3.25,
    "esiWageLimit" REAL NOT NULL DEFAULT 21000,
    "ptEnabled" BOOLEAN NOT NULL DEFAULT false,
    "ptThreshold" REAL NOT NULL DEFAULT 12000,
    "ptAmount" REAL NOT NULL DEFAULT 200,
    "address" TEXT,
    "signatoryName" TEXT,
    "signatoryTitle" TEXT,
    "requireDailyPlan" BOOLEAN NOT NULL DEFAULT true,
    "requireDailyReport" BOOLEAN NOT NULL DEFAULT true,
    "weeklyReportPenalty" BOOLEAN NOT NULL DEFAULT true,
    "hrCanRunPayroll" BOOLEAN NOT NULL DEFAULT true,
    "weeklyPenaltyFrom" DATETIME,
    "lastReminderSweep" DATETIME,
    "requireTwoStep" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_CompanySettings" ("address", "currency", "esiEmployeeRate", "esiEmployerRate", "esiEnabled", "esiWageLimit", "fiscalYearStart", "hrCanRunPayroll", "id", "lastReminderSweep", "lastWeeklyPenaltyCheck", "logoUrl", "name", "pfEnabled", "pfRate", "pfWageCap", "ptAmount", "ptEnabled", "ptThreshold", "requireDailyPlan", "requireDailyReport", "signatoryName", "signatoryTitle", "weeklyPenaltyFrom", "weeklyReportPenalty") SELECT "address", "currency", "esiEmployeeRate", "esiEmployerRate", "esiEnabled", "esiWageLimit", "fiscalYearStart", "hrCanRunPayroll", "id", "lastReminderSweep", "lastWeeklyPenaltyCheck", "logoUrl", "name", "pfEnabled", "pfRate", "pfWageCap", "ptAmount", "ptEnabled", "ptThreshold", "requireDailyPlan", "requireDailyReport", "signatoryName", "signatoryTitle", "weeklyPenaltyFrom", "weeklyReportPenalty" FROM "CompanySettings";
DROP TABLE "CompanySettings";
ALTER TABLE "new_CompanySettings" RENAME TO "CompanySettings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

