-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `dataKeyAt` DATETIME(3) NULL,
    ADD COLUMN `dataKeyId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Employee` ADD COLUMN `calendarUsedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `SalaryStructure` ADD COLUMN `sealed` TEXT NULL;

-- AlterTable
ALTER TABLE `Payslip` ADD COLUMN `sealed` TEXT NULL;

-- AlterTable
ALTER TABLE `ReviewLink` ADD COLUMN `expiresAt` DATETIME(3) NULL,
    ADD COLUMN `lastUsedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `DocumentIssue` MODIFY `renderedBody` MEDIUMTEXT NULL;

-- CreateTable
CREATE TABLE `ActivityLog` (
    `id` VARCHAR(191) NOT NULL,
    `at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actorId` VARCHAR(191) NULL,
    `actorName` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `summary` VARCHAR(191) NOT NULL,
    `ip` VARCHAR(191) NULL,

    INDEX `ActivityLog_at_idx`(`at`),
    INDEX `ActivityLog_action_at_idx`(`action`, `at`),
    INDEX `ActivityLog_actorId_at_idx`(`actorId`, `at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;


-- Review links made before they expired get ninety days from now.
UPDATE `ReviewLink` SET `expiresAt` = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 90 DAY) WHERE `expiresAt` IS NULL;
