-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "tallyCompany" TEXT;
ALTER TABLE "CompanySettings" ADD COLUMN "tallyFrom" DATETIME;
ALTER TABLE "CompanySettings" ADD COLUMN "tallyKeyAt" DATETIME;
ALTER TABLE "CompanySettings" ADD COLUMN "tallyKeyHash" TEXT;
ALTER TABLE "CompanySettings" ADD COLUMN "tallyLedgers" TEXT;
ALTER TABLE "CompanySettings" ADD COLUMN "tallySyncNote" TEXT;
ALTER TABLE "CompanySettings" ADD COLUMN "tallySyncedAt" DATETIME;

-- AlterTable
ALTER TABLE "Client" ADD COLUMN "tallyLedger" TEXT;

-- AlterTable
ALTER TABLE "ClientPayment" ADD COLUMN "tallyId" TEXT;

-- AlterTable
ALTER TABLE "LedgerEntry" ADD COLUMN "tallyId" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ClientInvoice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "dueDate" DATETIME NOT NULL,
    "amount" REAL NOT NULL,
    "periodStart" DATETIME NOT NULL,
    "periodEnd" DATETIME NOT NULL,
    "note" TEXT,
    "tallyId" TEXT,
    "awaitingReview" BOOLEAN NOT NULL DEFAULT false,
    "tallyNote" TEXT,
    "fileName" TEXT,
    "fileData" BLOB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientInvoice_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ClientInvoice" ("amount", "clientId", "createdAt", "date", "dueDate", "fileData", "fileName", "id", "note", "number", "periodEnd", "periodStart") SELECT "amount", "clientId", "createdAt", "date", "dueDate", "fileData", "fileName", "id", "note", "number", "periodEnd", "periodStart" FROM "ClientInvoice";
DROP TABLE "ClientInvoice";
ALTER TABLE "new_ClientInvoice" RENAME TO "ClientInvoice";
CREATE UNIQUE INDEX "ClientInvoice_clientId_number_key" ON "ClientInvoice"("clientId", "number");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

