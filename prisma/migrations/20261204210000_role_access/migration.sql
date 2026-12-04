-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "moduleAccess" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_DocumentIssue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "renderedBody" TEXT,
    "hasPay" BOOLEAN NOT NULL DEFAULT false,
    "issuedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewedAt" DATETIME,
    "acknowledgedAt" DATETIME,
    "revokedAt" DATETIME,
    CONSTRAINT "DocumentIssue_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DocumentIssue_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DocumentIssue_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_DocumentIssue" ("acknowledgedAt", "documentId", "employeeId", "id", "issuedAt", "issuedById", "renderedBody", "revokedAt", "title", "viewedAt") SELECT "acknowledgedAt", "documentId", "employeeId", "id", "issuedAt", "issuedById", "renderedBody", "revokedAt", "title", "viewedAt" FROM "DocumentIssue";
DROP TABLE "DocumentIssue";
ALTER TABLE "new_DocumentIssue" RENAME TO "DocumentIssue";
CREATE INDEX "DocumentIssue_employeeId_idx" ON "DocumentIssue"("employeeId");
CREATE INDEX "DocumentIssue_documentId_idx" ON "DocumentIssue"("documentId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- Accountant and BD Executive become sign-in roles; they used to be team roles.
UPDATE "User" SET "role" = 'ACCOUNTANT' WHERE "role" <> 'ADMIN' AND "id" IN (SELECT "userId" FROM "Employee" WHERE "jobRole" = 'ACCOUNTANT');
UPDATE "User" SET "role" = 'BD_EXECUTIVE' WHERE "role" <> 'ADMIN' AND "id" IN (SELECT "userId" FROM "Employee" WHERE "jobRole" = 'SALES');
UPDATE "Employee" SET "jobRole" = NULL WHERE "jobRole" IN ('ACCOUNTANT', 'SALES');
UPDATE "LearningModule" SET "jobRole" = NULL WHERE "jobRole" IN ('ACCOUNTANT', 'SALES');
UPDATE "Resource" SET "jobRole" = NULL WHERE "jobRole" IN ('ACCOUNTANT', 'SALES');
UPDATE "Task" SET "jobRole" = NULL WHERE "jobRole" IN ('ACCOUNTANT', 'SALES');
UPDATE "Kpi" SET "jobRole" = NULL WHERE "jobRole" IN ('ACCOUNTANT', 'SALES');

-- Letters already issued that talk about pay are treated as salary letters.
UPDATE "DocumentIssue" SET "hasPay" = true WHERE "documentId" IN (SELECT "id" FROM "Document" WHERE "category" = 'LETTER') AND ("renderedBody" LIKE '%salary%' OR "documentId" IN (SELECT "id" FROM "Document" WHERE "body" LIKE '%Salary}}%'));
