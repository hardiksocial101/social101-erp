-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `leadOwnerId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `Lead` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `company` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `phoneKey` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `services` VARCHAR(191) NULL,
    `budget` VARCHAR(191) NULL,
    `message` TEXT NULL,
    `source` VARCHAR(191) NOT NULL DEFAULT 'OTHER',
    `campaign` VARCHAR(191) NULL,
    `adName` VARCHAR(191) NULL,
    `utmSource` VARCHAR(191) NULL,
    `utmMedium` VARCHAR(191) NULL,
    `utmCampaign` VARCHAR(191) NULL,
    `clickId` TEXT NULL,
    `pageUrl` TEXT NULL,
    `externalId` VARCHAR(191) NULL,
    `needsDetails` BOOLEAN NOT NULL DEFAULT false,
    `isTest` BOOLEAN NOT NULL DEFAULT false,
    `duplicateOfId` VARCHAR(191) NULL,
    `stage` VARCHAR(191) NOT NULL DEFAULT 'NEW',
    `value` DOUBLE NULL,
    `ownerId` VARCHAR(191) NULL,
    `nextFollowUpAt` DATETIME(3) NULL,
    `followUpAlertedAt` DATETIME(3) NULL,
    `firstContactedAt` DATETIME(3) NULL,
    `lastActivityAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `wonAt` DATETIME(3) NULL,
    `lostAt` DATETIME(3) NULL,
    `lostReason` TEXT NULL,
    `clientId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Lead_externalId_key`(`externalId`),
    INDEX `Lead_stage_idx`(`stage`),
    INDEX `Lead_ownerId_idx`(`ownerId`),
    INDEX `Lead_phoneKey_idx`(`phoneKey`),
    INDEX `Lead_email_idx`(`email`),
    INDEX `Lead_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadActivity` (
    `id` VARCHAR(191) NOT NULL,
    `leadId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `byId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LeadActivity_leadId_createdAt_idx`(`leadId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MarketingSpend` (
    `month` VARCHAR(191) NOT NULL,
    `source` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,

    PRIMARY KEY (`month`, `source`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Lead` ADD CONSTRAINT `Lead_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Lead` ADD CONSTRAINT `Lead_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadActivity` ADD CONSTRAINT `LeadActivity_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadActivity` ADD CONSTRAINT `LeadActivity_byId_fkey` FOREIGN KEY (`byId`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

