-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `lastReminderSweep` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Employee` ADD COLUMN `jobRole` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Client` ADD COLUMN `billingAddress` TEXT NULL,
    ADD COLUMN `billingEmail` VARCHAR(191) NULL,
    ADD COLUMN `billingTerms` TEXT NULL,
    ADD COLUMN `brief` TEXT NULL,
    ADD COLUMN `driveFolderUrl` TEXT NULL,
    ADD COLUMN `goals` TEXT NULL,
    ADD COLUMN `gstin` VARCHAR(191) NULL,
    ADD COLUMN `legalName` VARCHAR(191) NULL,
    ADD COLUMN `monthlyFee` DOUBLE NULL,
    ADD COLUMN `onboardedAt` DATETIME(3) NULL,
    ADD COLUMN `teamLeaderId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `ClientAllocation` (
    `clientId` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,
    `jobRole` VARCHAR(191) NOT NULL,

    INDEX `ClientAllocation_employeeId_idx`(`employeeId`),
    PRIMARY KEY (`clientId`, `employeeId`, `jobRole`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientService` (
    `clientId` VARCHAR(191) NOT NULL,
    `service` VARCHAR(191) NOT NULL,
    `goals` TEXT NULL,
    `objectives` TEXT NULL,
    `driveUrl` TEXT NULL,

    PRIMARY KEY (`clientId`, `service`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientCredential` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `platform` VARCHAR(191) NOT NULL,
    `username` VARCHAR(191) NOT NULL,
    `sealed` TEXT NOT NULL,
    `url` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClientCredential_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CredentialAccess` (
    `id` VARCHAR(191) NOT NULL,
    `credentialId` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CredentialAccess_credentialId_idx`(`credentialId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DeliverableTarget` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `monthly` INTEGER NOT NULL,

    INDEX `DeliverableTarget_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DeliverableEntry` (
    `targetId` VARCHAR(191) NOT NULL,
    `month` VARCHAR(191) NOT NULL,
    `done` INTEGER NOT NULL,

    PRIMARY KEY (`targetId`, `month`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WorkRequest` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `brief` TEXT NULL,
    `referenceUrl` TEXT NULL,
    `deliveryUrl` TEXT NULL,
    `dueDate` DATETIME(3) NOT NULL,
    `priority` VARCHAR(191) NOT NULL DEFAULT 'MEDIUM',
    `status` VARCHAR(191) NOT NULL DEFAULT 'REQUESTED',
    `requestedById` VARCHAR(191) NOT NULL,
    `assigneeId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `WorkRequest_clientId_idx`(`clientId`),
    INDEX `WorkRequest_assigneeId_status_idx`(`assigneeId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WorkNote` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `WorkNote_requestId_idx`(`requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Shoot` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `brief` TEXT NULL,
    `location` VARCHAR(191) NULL,
    `preferredDate` DATETIME(3) NULL,
    `date` DATETIME(3) NULL,
    `startTime` VARCHAR(191) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'REQUESTED',
    `driveUrl` TEXT NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Shoot_clientId_idx`(`clientId`),
    INDEX `Shoot_date_idx`(`date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShootCrew` (
    `shootId` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`shootId`, `employeeId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShootCost` (
    `id` VARCHAR(191) NOT NULL,
    `shootId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,

    INDEX `ShootCost_shootId_idx`(`shootId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientReport` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `cadence` VARCHAR(191) NOT NULL,
    `area` VARCHAR(191) NOT NULL,
    `periodStart` DATETIME(3) NOT NULL,
    `summary` TEXT NOT NULL,
    `url` TEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'REVIEW',
    `reviewNote` TEXT NULL,
    `sharedAt` DATETIME(3) NULL,
    `rating` INTEGER NULL,
    `feedback` TEXT NULL,
    `feedbackBy` VARCHAR(191) NULL,
    `feedbackAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ClientReport_clientId_cadence_area_periodStart_key`(`clientId`, `cadence`, `area`, `periodStart`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Client` ADD CONSTRAINT `Client_teamLeaderId_fkey` FOREIGN KEY (`teamLeaderId`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientAllocation` ADD CONSTRAINT `ClientAllocation_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientAllocation` ADD CONSTRAINT `ClientAllocation_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientService` ADD CONSTRAINT `ClientService_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientCredential` ADD CONSTRAINT `ClientCredential_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CredentialAccess` ADD CONSTRAINT `CredentialAccess_credentialId_fkey` FOREIGN KEY (`credentialId`) REFERENCES `ClientCredential`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CredentialAccess` ADD CONSTRAINT `CredentialAccess_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DeliverableTarget` ADD CONSTRAINT `DeliverableTarget_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DeliverableEntry` ADD CONSTRAINT `DeliverableEntry_targetId_fkey` FOREIGN KEY (`targetId`) REFERENCES `DeliverableTarget`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WorkRequest` ADD CONSTRAINT `WorkRequest_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WorkRequest` ADD CONSTRAINT `WorkRequest_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WorkRequest` ADD CONSTRAINT `WorkRequest_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WorkNote` ADD CONSTRAINT `WorkNote_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `WorkRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `WorkNote` ADD CONSTRAINT `WorkNote_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Shoot` ADD CONSTRAINT `Shoot_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Shoot` ADD CONSTRAINT `Shoot_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShootCrew` ADD CONSTRAINT `ShootCrew_shootId_fkey` FOREIGN KEY (`shootId`) REFERENCES `Shoot`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShootCrew` ADD CONSTRAINT `ShootCrew_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShootCost` ADD CONSTRAINT `ShootCost_shootId_fkey` FOREIGN KEY (`shootId`) REFERENCES `Shoot`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientReport` ADD CONSTRAINT `ClientReport_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientReport` ADD CONSTRAINT `ClientReport_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

