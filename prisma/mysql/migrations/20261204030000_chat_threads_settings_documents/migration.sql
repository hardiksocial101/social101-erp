-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `address` TEXT NULL,
    ADD COLUMN `hrCanRunPayroll` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `requireDailyPlan` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `requireDailyReport` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `signatoryName` VARCHAR(191) NULL,
    ADD COLUMN `signatoryTitle` VARCHAR(191) NULL,
    ADD COLUMN `weeklyReportPenalty` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `Employee` ADD COLUMN `lastSeenAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `ChannelMember` ADD COLUMN `typingAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `ChatMessage` ADD COLUMN `editedAt` DATETIME(3) NULL,
    ADD COLUMN `parentId` VARCHAR(191) NULL,
    ADD COLUMN `pinnedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `ChatReaction` (
    `messageId` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,
    `emoji` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`messageId`, `employeeId`, `emoji`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatFile` (
    `id` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NOT NULL,
    `fileName` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(191) NOT NULL,
    `size` INTEGER NOT NULL,
    `data` LONGBLOB NOT NULL,

    INDEX `ChatFile_messageId_idx`(`messageId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Document` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(300) NOT NULL,
    `category` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `body` TEXT NULL,
    `videoUrl` TEXT NULL,
    `fileName` VARCHAR(191) NULL,
    `mimeType` VARCHAR(191) NULL,
    `fileSize` INTEGER NULL,
    `fileData` LONGBLOB NULL,
    `requiresAck` BOOLEAN NOT NULL DEFAULT true,
    `forNewStaff` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Document_category_idx`(`category`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentIssue` (
    `id` VARCHAR(191) NOT NULL,
    `documentId` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,
    `issuedById` VARCHAR(191) NOT NULL,
    `title` VARCHAR(300) NOT NULL,
    `renderedBody` TEXT NULL,
    `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `viewedAt` DATETIME(3) NULL,
    `acknowledgedAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,

    INDEX `DocumentIssue_employeeId_idx`(`employeeId`),
    INDEX `DocumentIssue_documentId_idx`(`documentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ChatMessage_parentId_idx` ON `ChatMessage`(`parentId`);

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `ChatMessage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatReaction` ADD CONSTRAINT `ChatReaction_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `ChatMessage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatReaction` ADD CONSTRAINT `ChatReaction_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatFile` ADD CONSTRAINT `ChatFile_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `ChatMessage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentIssue` ADD CONSTRAINT `DocumentIssue_documentId_fkey` FOREIGN KEY (`documentId`) REFERENCES `Document`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentIssue` ADD CONSTRAINT `DocumentIssue_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentIssue` ADD CONSTRAINT `DocumentIssue_issuedById_fkey` FOREIGN KEY (`issuedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

