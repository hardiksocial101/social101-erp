-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `birthdayWishes` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `lastBirthdaySweep` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `ChatMessage` ADD COLUMN `system` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `VendorRequest` (
    `id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL DEFAULT 'PAYMENT',
    `vendorName` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NULL,
    `dueDate` DATETIME(3) NOT NULL,
    `purpose` TEXT NOT NULL,
    `payDetails` TEXT NULL,
    `clientId` VARCHAR(191) NULL,
    `audience` VARCHAR(191) NOT NULL DEFAULT 'ACCOUNTANT',
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `fileName` VARCHAR(191) NULL,
    `mimeType` VARCHAR(191) NULL,
    `fileData` LONGBLOB NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `decidedById` VARCHAR(191) NULL,
    `decisionNote` TEXT NULL,
    `decidedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `paidMode` VARCHAR(191) NULL,
    `paidReference` VARCHAR(191) NULL,
    `lastNudgeAt` DATETIME(3) NULL,
    `dueAlertAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `VendorRequest_status_dueDate_idx`(`status`, `dueDate`),
    INDEX `VendorRequest_requestedById_idx`(`requestedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CashEntry` (
    `id` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `direction` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `party` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `clientId` VARCHAR(191) NULL,
    `fileName` VARCHAR(191) NULL,
    `mimeType` VARCHAR(191) NULL,
    `fileData` LONGBLOB NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `voidedAt` DATETIME(3) NULL,
    `voidedById` VARCHAR(191) NULL,
    `voidReason` TEXT NULL,
    `vendorRequestId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `CashEntry_number_key`(`number`),
    UNIQUE INDEX `CashEntry_vendorRequestId_key`(`vendorRequestId`),
    INDEX `CashEntry_date_idx`(`date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `VendorRequest` ADD CONSTRAINT `VendorRequest_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VendorRequest` ADD CONSTRAINT `VendorRequest_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VendorRequest` ADD CONSTRAINT `VendorRequest_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CashEntry` ADD CONSTRAINT `CashEntry_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CashEntry` ADD CONSTRAINT `CashEntry_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CashEntry` ADD CONSTRAINT `CashEntry_voidedById_fkey` FOREIGN KEY (`voidedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CashEntry` ADD CONSTRAINT `CashEntry_vendorRequestId_fkey` FOREIGN KEY (`vendorRequestId`) REFERENCES `VendorRequest`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

