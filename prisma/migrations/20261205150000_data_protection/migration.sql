-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "dataKeyAt" DATETIME;
ALTER TABLE "CompanySettings" ADD COLUMN "dataKeyId" TEXT;

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN "calendarUsedAt" DATETIME;

-- AlterTable
ALTER TABLE "SalaryStructure" ADD COLUMN "sealed" TEXT;

-- AlterTable
ALTER TABLE "Payslip" ADD COLUMN "sealed" TEXT;

-- AlterTable
ALTER TABLE "ReviewLink" ADD COLUMN "expiresAt" DATETIME;
ALTER TABLE "ReviewLink" ADD COLUMN "lastUsedAt" DATETIME;

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "ip" TEXT
);

-- CreateIndex
CREATE INDEX "ActivityLog_at_idx" ON "ActivityLog"("at");

-- CreateIndex
CREATE INDEX "ActivityLog_action_at_idx" ON "ActivityLog"("action", "at");

-- CreateIndex
CREATE INDEX "ActivityLog_actorId_at_idx" ON "ActivityLog"("actorId", "at");


-- Review links made before they expired get ninety days from now.
UPDATE "ReviewLink" SET "expiresAt" = strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now', '+90 days') WHERE "expiresAt" IS NULL;
