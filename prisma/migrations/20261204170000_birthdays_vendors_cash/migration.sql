-- CreateTable
CREATE TABLE "VendorRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL DEFAULT 'PAYMENT',
    "vendorName" TEXT NOT NULL,
    "amount" REAL,
    "dueDate" DATETIME NOT NULL,
    "purpose" TEXT NOT NULL,
    "payDetails" TEXT,
    "clientId" TEXT,
    "audience" TEXT NOT NULL DEFAULT 'ACCOUNTANT',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileData" BLOB,
    "requestedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decisionNote" TEXT,
    "decidedAt" DATETIME,
    "paidAt" DATETIME,
    "paidMode" TEXT,
    "paidReference" TEXT,
    "lastNudgeAt" DATETIME,
    "dueAlertAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VendorRequest_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "VendorRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "VendorRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CashEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "number" INTEGER NOT NULL,
    "date" DATETIME NOT NULL,
    "direction" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "party" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "clientId" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileData" BLOB,
    "createdById" TEXT NOT NULL,
    "voidedAt" DATETIME,
    "voidedById" TEXT,
    "voidReason" TEXT,
    "vendorRequestId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CashEntry_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CashEntry_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashEntry_vendorRequestId_fkey" FOREIGN KEY ("vendorRequestId") REFERENCES "VendorRequest" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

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
    "lastBirthdaySweep" DATETIME
);
INSERT INTO "new_CompanySettings" ("address", "currency", "daysListVersion", "emailNotifications", "esiEmployeeRate", "esiEmployerRate", "esiEnabled", "esiWageLimit", "fiscalYearStart", "graceMinutes", "hrCanRunPayroll", "id", "lastReminderSweep", "lastWeeklyPenaltyCheck", "logoUrl", "minDailyTodos", "name", "officeStart", "pfEnabled", "pfRate", "pfWageCap", "ptAmount", "ptEnabled", "ptThreshold", "requireDailyPlan", "requireDailyReport", "requireTwoStep", "signatoryName", "signatoryTitle", "weeklyPenaltyFrom", "weeklyReportPenalty", "weightClientRating", "weightIdeas", "weightProductivity", "weightPunctuality", "weightTeamwork") SELECT "address", "currency", "daysListVersion", "emailNotifications", "esiEmployeeRate", "esiEmployerRate", "esiEnabled", "esiWageLimit", "fiscalYearStart", "graceMinutes", "hrCanRunPayroll", "id", "lastReminderSweep", "lastWeeklyPenaltyCheck", "logoUrl", "minDailyTodos", "name", "officeStart", "pfEnabled", "pfRate", "pfWageCap", "ptAmount", "ptEnabled", "ptThreshold", "requireDailyPlan", "requireDailyReport", "requireTwoStep", "signatoryName", "signatoryTitle", "weeklyPenaltyFrom", "weeklyReportPenalty", "weightClientRating", "weightIdeas", "weightProductivity", "weightPunctuality", "weightTeamwork" FROM "CompanySettings";
DROP TABLE "CompanySettings";
ALTER TABLE "new_CompanySettings" RENAME TO "CompanySettings";
CREATE TABLE "new_ChatMessage" (
    "system" BOOLEAN NOT NULL DEFAULT false,
    "id" TEXT NOT NULL PRIMARY KEY,
    "channelId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "editedAt" DATETIME,
    "pinnedAt" DATETIME,
    "parentId" TEXT,
    CONSTRAINT "ChatMessage_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "Channel" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChatMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ChatMessage_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "ChatMessage" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ChatMessage" ("authorId", "body", "channelId", "createdAt", "deletedAt", "editedAt", "id", "parentId", "pinnedAt", "updatedAt") SELECT "authorId", "body", "channelId", "createdAt", "deletedAt", "editedAt", "id", "parentId", "pinnedAt", "updatedAt" FROM "ChatMessage";
DROP TABLE "ChatMessage";
ALTER TABLE "new_ChatMessage" RENAME TO "ChatMessage";
CREATE INDEX "ChatMessage_parentId_idx" ON "ChatMessage"("parentId");
CREATE INDEX "ChatMessage_channelId_createdAt_idx" ON "ChatMessage"("channelId", "createdAt");
CREATE INDEX "ChatMessage_channelId_updatedAt_idx" ON "ChatMessage"("channelId", "updatedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "VendorRequest_status_dueDate_idx" ON "VendorRequest"("status", "dueDate");

-- CreateIndex
CREATE INDEX "VendorRequest_requestedById_idx" ON "VendorRequest"("requestedById");

-- CreateIndex
CREATE UNIQUE INDEX "CashEntry_number_key" ON "CashEntry"("number");

-- CreateIndex
CREATE UNIQUE INDEX "CashEntry_vendorRequestId_key" ON "CashEntry"("vendorRequestId");

-- CreateIndex
CREATE INDEX "CashEntry_date_idx" ON "CashEntry"("date");

