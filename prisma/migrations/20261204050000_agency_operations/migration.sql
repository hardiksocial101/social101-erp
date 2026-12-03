-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "lastReminderSweep" DATETIME;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN "jobRole" TEXT;

-- CreateTable
CREATE TABLE "ClientAllocation" (
    "clientId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "jobRole" TEXT NOT NULL,

    PRIMARY KEY ("clientId", "employeeId", "jobRole"),
    CONSTRAINT "ClientAllocation_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClientAllocation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ClientService" (
    "clientId" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "goals" TEXT,
    "objectives" TEXT,
    "driveUrl" TEXT,

    PRIMARY KEY ("clientId", "service"),
    CONSTRAINT "ClientService_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ClientCredential" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "sealed" TEXT NOT NULL,
    "url" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ClientCredential_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CredentialAccess" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "credentialId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CredentialAccess_credentialId_fkey" FOREIGN KEY ("credentialId") REFERENCES "ClientCredential" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CredentialAccess_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DeliverableTarget" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "monthly" INTEGER NOT NULL,
    CONSTRAINT "DeliverableTarget_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DeliverableEntry" (
    "targetId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "done" INTEGER NOT NULL,

    PRIMARY KEY ("targetId", "month"),
    CONSTRAINT "DeliverableEntry_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "DeliverableTarget" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorkRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "brief" TEXT,
    "referenceUrl" TEXT,
    "deliveryUrl" TEXT,
    "dueDate" DATETIME NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "requestedById" TEXT NOT NULL,
    "assigneeId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WorkRequest_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "WorkRequest_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorkNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "requestId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkNote_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "WorkRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Shoot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "brief" TEXT,
    "location" TEXT,
    "preferredDate" DATETIME,
    "date" DATETIME,
    "startTime" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "driveUrl" TEXT,
    "requestedById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Shoot_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Shoot_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ShootCrew" (
    "shootId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,

    PRIMARY KEY ("shootId", "employeeId"),
    CONSTRAINT "ShootCrew_shootId_fkey" FOREIGN KEY ("shootId") REFERENCES "Shoot" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ShootCrew_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ShootCost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shootId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    CONSTRAINT "ShootCost_shootId_fkey" FOREIGN KEY ("shootId") REFERENCES "Shoot" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ClientReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "cadence" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "periodStart" DATETIME NOT NULL,
    "summary" TEXT NOT NULL,
    "url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REVIEW',
    "reviewNote" TEXT,
    "sharedAt" DATETIME,
    "rating" INTEGER,
    "feedback" TEXT,
    "feedbackBy" TEXT,
    "feedbackAt" DATETIME,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientReport_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClientReport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Client" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "industry" TEXT,
    "website" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "accountManagerId" TEXT,
    "startDate" DATETIME NOT NULL,
    "notes" TEXT,
    "teamLeaderId" TEXT,
    "legalName" TEXT,
    "billingAddress" TEXT,
    "gstin" TEXT,
    "billingEmail" TEXT,
    "monthlyFee" REAL,
    "billingTerms" TEXT,
    "driveFolderUrl" TEXT,
    "brief" TEXT,
    "goals" TEXT,
    "onboardedAt" DATETIME,
    "maxRevisionRounds" INTEGER NOT NULL DEFAULT 2,
    "reviewWindowHours" INTEGER NOT NULL DEFAULT 48,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Client_accountManagerId_fkey" FOREIGN KEY ("accountManagerId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Client_teamLeaderId_fkey" FOREIGN KEY ("teamLeaderId") REFERENCES "Employee" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Client" ("accountManagerId", "createdAt", "id", "industry", "maxRevisionRounds", "name", "notes", "reviewWindowHours", "startDate", "status", "website") SELECT "accountManagerId", "createdAt", "id", "industry", "maxRevisionRounds", "name", "notes", "reviewWindowHours", "startDate", "status", "website" FROM "Client";
DROP TABLE "Client";
ALTER TABLE "new_Client" RENAME TO "Client";
CREATE INDEX "Client_accountManagerId_idx" ON "Client"("accountManagerId");
CREATE INDEX "Client_status_idx" ON "Client"("status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ClientAllocation_employeeId_idx" ON "ClientAllocation"("employeeId");

-- CreateIndex
CREATE INDEX "ClientCredential_clientId_idx" ON "ClientCredential"("clientId");

-- CreateIndex
CREATE INDEX "CredentialAccess_credentialId_idx" ON "CredentialAccess"("credentialId");

-- CreateIndex
CREATE INDEX "DeliverableTarget_clientId_idx" ON "DeliverableTarget"("clientId");

-- CreateIndex
CREATE INDEX "WorkRequest_clientId_idx" ON "WorkRequest"("clientId");

-- CreateIndex
CREATE INDEX "WorkRequest_assigneeId_status_idx" ON "WorkRequest"("assigneeId", "status");

-- CreateIndex
CREATE INDEX "WorkNote_requestId_idx" ON "WorkNote"("requestId");

-- CreateIndex
CREATE INDEX "Shoot_clientId_idx" ON "Shoot"("clientId");

-- CreateIndex
CREATE INDEX "Shoot_date_idx" ON "Shoot"("date");

-- CreateIndex
CREATE INDEX "ShootCost_shootId_idx" ON "ShootCost"("shootId");

-- CreateIndex
CREATE UNIQUE INDEX "ClientReport_clientId_cadence_area_periodStart_key" ON "ClientReport"("clientId", "cadence", "area", "periodStart");

