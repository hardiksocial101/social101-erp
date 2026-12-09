-- AlterTable
ALTER TABLE `Task` ADD COLUMN `estimateHours` DOUBLE NULL,
    ADD COLUMN `socialPostId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `DailyTodoItem` ADD COLUMN `clientId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `TaskDueChange` (
    `id` VARCHAR(191) NOT NULL,
    `taskId` VARCHAR(191) NOT NULL,
    `byId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `fromDue` DATETIME(3) NULL,
    `toDue` DATETIME(3) NOT NULL,
    `reason` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'APPLIED',
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decisionNote` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TaskDueChange_taskId_createdAt_idx`(`taskId`, `createdAt`),
    INDEX `TaskDueChange_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Asset` (
    `id` VARCHAR(191) NOT NULL,
    `tag` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NOT NULL,
    `serial` VARCHAR(191) NULL,
    `notes` VARCHAR(191) NULL,
    `purchasedOn` DATETIME(3) NULL,
    `condition` VARCHAR(191) NOT NULL DEFAULT 'GOOD',
    `status` VARCHAR(191) NOT NULL DEFAULT 'AVAILABLE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Asset_tag_key`(`tag`),
    INDEX `Asset_status_idx`(`status`),
    INDEX `Asset_category_idx`(`category`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AssetAllocation` (
    `id` VARCHAR(191) NOT NULL,
    `assetId` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,
    `allocatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `allocatedById` VARCHAR(191) NOT NULL,
    `purpose` VARCHAR(191) NULL,
    `dueBackOn` DATETIME(3) NULL,
    `conditionOut` VARCHAR(191) NOT NULL DEFAULT 'GOOD',
    `returnedAt` DATETIME(3) NULL,
    `receivedById` VARCHAR(191) NULL,
    `conditionIn` VARCHAR(191) NULL,
    `returnNote` VARCHAR(191) NULL,

    INDEX `AssetAllocation_assetId_returnedAt_idx`(`assetId`, `returnedAt`),
    INDEX `AssetAllocation_employeeId_returnedAt_idx`(`employeeId`, `returnedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AssetRequest` (
    `id` VARCHAR(191) NOT NULL,
    `assetId` VARCHAR(191) NOT NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `neededFrom` DATETIME(3) NOT NULL,
    `neededUntil` DATETIME(3) NULL,
    `purpose` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decisionNote` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AssetRequest_assetId_status_idx`(`assetId`, `status`),
    INDEX `AssetRequest_requestedById_idx`(`requestedById`),
    INDEX `AssetRequest_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `Task_socialPostId_key` ON `Task`(`socialPostId`);

-- AddForeignKey
ALTER TABLE `Task` ADD CONSTRAINT `Task_socialPostId_fkey` FOREIGN KEY (`socialPostId`) REFERENCES `SocialPost`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DailyTodoItem` ADD CONSTRAINT `DailyTodoItem_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskDueChange` ADD CONSTRAINT `TaskDueChange_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskDueChange` ADD CONSTRAINT `TaskDueChange_byId_fkey` FOREIGN KEY (`byId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TaskDueChange` ADD CONSTRAINT `TaskDueChange_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssetAllocation` ADD CONSTRAINT `AssetAllocation_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `Asset`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssetAllocation` ADD CONSTRAINT `AssetAllocation_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssetAllocation` ADD CONSTRAINT `AssetAllocation_allocatedById_fkey` FOREIGN KEY (`allocatedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssetAllocation` ADD CONSTRAINT `AssetAllocation_receivedById_fkey` FOREIGN KEY (`receivedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssetRequest` ADD CONSTRAINT `AssetRequest_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `Asset`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssetRequest` ADD CONSTRAINT `AssetRequest_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssetRequest` ADD CONSTRAINT `AssetRequest_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

