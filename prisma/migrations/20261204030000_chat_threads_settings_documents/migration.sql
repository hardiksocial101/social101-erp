-- AlterTable
ALTER TABLE "Employee" ADD COLUMN "lastSeenAt" DATETIME;

-- AlterTable
ALTER TABLE "ChannelMember" ADD COLUMN "typingAt" DATETIME;

-- CreateTable
CREATE TABLE "ChatReaction" (
    "messageId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,

    PRIMARY KEY ("messageId", "employeeId", "emoji"),
    CONSTRAINT "ChatReaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChatReaction_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChatFile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "messageId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BLOB NOT NULL,
    CONSTRAINT "ChatFile_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "body" TEXT,
    "videoUrl" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "fileData" BLOB,
    "requiresAck" BOOLEAN NOT NULL DEFAULT true,
    "forNewStaff" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "DocumentIssue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "renderedBody" TEXT,
    "issuedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewedAt" DATETIME,
    "acknowledgedAt" DATETIME,
    "revokedAt" DATETIME,
    CONSTRAINT "DocumentIssue_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DocumentIssue_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DocumentIssue_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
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
    "hrCanRunPayroll" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "new_CompanySettings" ("currency", "esiEmployeeRate", "esiEmployerRate", "esiEnabled", "esiWageLimit", "fiscalYearStart", "id", "lastWeeklyPenaltyCheck", "logoUrl", "name", "pfEnabled", "pfRate", "pfWageCap", "ptAmount", "ptEnabled", "ptThreshold") SELECT "currency", "esiEmployeeRate", "esiEmployerRate", "esiEnabled", "esiWageLimit", "fiscalYearStart", "id", "lastWeeklyPenaltyCheck", "logoUrl", "name", "pfEnabled", "pfRate", "pfWageCap", "ptAmount", "ptEnabled", "ptThreshold" FROM "CompanySettings";
DROP TABLE "CompanySettings";
ALTER TABLE "new_CompanySettings" RENAME TO "CompanySettings";
CREATE TABLE "new_ChatMessage" (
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
INSERT INTO "new_ChatMessage" ("authorId", "body", "channelId", "createdAt", "deletedAt", "id", "updatedAt") SELECT "authorId", "body", "channelId", "createdAt", "deletedAt", "id", "updatedAt" FROM "ChatMessage";
DROP TABLE "ChatMessage";
ALTER TABLE "new_ChatMessage" RENAME TO "ChatMessage";
CREATE INDEX "ChatMessage_parentId_idx" ON "ChatMessage"("parentId");
CREATE INDEX "ChatMessage_channelId_createdAt_idx" ON "ChatMessage"("channelId", "createdAt");
CREATE INDEX "ChatMessage_channelId_updatedAt_idx" ON "ChatMessage"("channelId", "updatedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ChatFile_messageId_idx" ON "ChatFile"("messageId");

-- CreateIndex
CREATE INDEX "Document_category_idx" ON "Document"("category");

-- CreateIndex
CREATE INDEX "DocumentIssue_employeeId_idx" ON "DocumentIssue"("employeeId");

-- CreateIndex
CREATE INDEX "DocumentIssue_documentId_idx" ON "DocumentIssue"("documentId");

