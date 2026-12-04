-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `tallyCompany` VARCHAR(191) NULL,
    ADD COLUMN `tallyFrom` DATETIME(3) NULL,
    ADD COLUMN `tallyKeyAt` DATETIME(3) NULL,
    ADD COLUMN `tallyKeyHash` VARCHAR(191) NULL,
    ADD COLUMN `tallyLedgers` MEDIUMTEXT NULL,
    ADD COLUMN `tallySyncNote` TEXT NULL,
    ADD COLUMN `tallySyncedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Client` ADD COLUMN `tallyLedger` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `ClientInvoice` ADD COLUMN `awaitingReview` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `tallyId` VARCHAR(191) NULL,
    ADD COLUMN `tallyNote` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `ClientPayment` ADD COLUMN `tallyId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `LedgerEntry` ADD COLUMN `tallyId` VARCHAR(191) NULL;

