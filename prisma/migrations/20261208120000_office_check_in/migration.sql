-- AlterTable
ALTER TABLE "AttendanceRecord" ADD COLUMN "checkInAccuracy" REAL;
ALTER TABLE "AttendanceRecord" ADD COLUMN "checkInAway" TEXT;
ALTER TABLE "AttendanceRecord" ADD COLUMN "checkInDistance" INTEGER;
ALTER TABLE "AttendanceRecord" ADD COLUMN "checkInLat" REAL;
ALTER TABLE "AttendanceRecord" ADD COLUMN "checkInLng" REAL;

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
    "requireTwoStep" BOOLEAN NOT NULL DEFAULT false,
    "minDailyTodos" INTEGER NOT NULL DEFAULT 4,
    "weekdayStart" TEXT NOT NULL DEFAULT '09:45',
    "weekdayEnd" TEXT NOT NULL DEFAULT '18:45',
    "saturdayStart" TEXT NOT NULL DEFAULT '09:45',
    "saturdayEnd" TEXT NOT NULL DEFAULT '16:30',
    "autoCheckOut" BOOLEAN NOT NULL DEFAULT true,
    "earliestInTime" TEXT NOT NULL DEFAULT '09:30',
    "locationCheckIn" BOOLEAN NOT NULL DEFAULT false,
    "officeLat" REAL,
    "officeLng" REAL,
    "officeRadius" INTEGER NOT NULL DEFAULT 200,
    "lastHoursReminder" TEXT,
    "leaveFrom" TEXT,
    "emailNotifications" BOOLEAN NOT NULL DEFAULT true,
    "officeStart" TEXT NOT NULL DEFAULT '10:00',
    "graceMinutes" INTEGER NOT NULL DEFAULT 15,
    "weightPunctuality" INTEGER NOT NULL DEFAULT 20,
    "weightProductivity" INTEGER NOT NULL DEFAULT 30,
    "weightClientRating" INTEGER NOT NULL DEFAULT 30,
    "weightTeamwork" INTEGER NOT NULL DEFAULT 10,
    "weightIdeas" INTEGER NOT NULL DEFAULT 10,
    "daysListVersion" INTEGER NOT NULL DEFAULT 0,
    "birthdayWishes" BOOLEAN NOT NULL DEFAULT true,
    "leadOwnerId" TEXT,
    "lastBirthdaySweep" DATETIME,
    "moduleAccess" TEXT,
    "tallyKeyHash" TEXT,
    "tallyKeyAt" DATETIME,
    "tallyCompany" TEXT,
    "tallyFrom" DATETIME,
    "tallySyncedAt" DATETIME,
    "tallySyncNote" TEXT,
    "tallyLedgers" TEXT,
    "dataKeyId" TEXT,
    "dataKeyAt" DATETIME
);
INSERT INTO "new_CompanySettings" ("address", "autoCheckOut", "birthdayWishes", "currency", "dataKeyAt", "dataKeyId", "daysListVersion", "emailNotifications", "esiEmployeeRate", "esiEmployerRate", "esiEnabled", "esiWageLimit", "fiscalYearStart", "graceMinutes", "hrCanRunPayroll", "id", "lastBirthdaySweep", "lastHoursReminder", "lastReminderSweep", "lastWeeklyPenaltyCheck", "leadOwnerId", "leaveFrom", "logoUrl", "minDailyTodos", "moduleAccess", "name", "officeStart", "pfEnabled", "pfRate", "pfWageCap", "ptAmount", "ptEnabled", "ptThreshold", "requireDailyPlan", "requireDailyReport", "requireTwoStep", "saturdayEnd", "saturdayStart", "signatoryName", "signatoryTitle", "tallyCompany", "tallyFrom", "tallyKeyAt", "tallyKeyHash", "tallyLedgers", "tallySyncNote", "tallySyncedAt", "weekdayEnd", "weekdayStart", "weeklyPenaltyFrom", "weeklyReportPenalty", "weightClientRating", "weightIdeas", "weightProductivity", "weightPunctuality", "weightTeamwork") SELECT "address", "autoCheckOut", "birthdayWishes", "currency", "dataKeyAt", "dataKeyId", "daysListVersion", "emailNotifications", "esiEmployeeRate", "esiEmployerRate", "esiEnabled", "esiWageLimit", "fiscalYearStart", "graceMinutes", "hrCanRunPayroll", "id", "lastBirthdaySweep", "lastHoursReminder", "lastReminderSweep", "lastWeeklyPenaltyCheck", "leadOwnerId", "leaveFrom", "logoUrl", "minDailyTodos", "moduleAccess", "name", "officeStart", "pfEnabled", "pfRate", "pfWageCap", "ptAmount", "ptEnabled", "ptThreshold", "requireDailyPlan", "requireDailyReport", "requireTwoStep", "saturdayEnd", "saturdayStart", "signatoryName", "signatoryTitle", "tallyCompany", "tallyFrom", "tallyKeyAt", "tallyKeyHash", "tallyLedgers", "tallySyncNote", "tallySyncedAt", "weekdayEnd", "weekdayStart", "weeklyPenaltyFrom", "weeklyReportPenalty", "weightClientRating", "weightIdeas", "weightProductivity", "weightPunctuality", "weightTeamwork" FROM "CompanySettings";
DROP TABLE "CompanySettings";
ALTER TABLE "new_CompanySettings" RENAME TO "CompanySettings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

