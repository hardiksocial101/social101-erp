-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `daysListVersion` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `Festival` ADD COLUMN `sectors` VARCHAR(191) NULL;

