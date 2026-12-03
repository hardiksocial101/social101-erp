-- AlterTable
ALTER TABLE `User` ADD COLUMN `backupCodes` TEXT NULL,
    ADD COLUMN `mustChangePassword` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `sessionVersion` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `totpEnabledAt` DATETIME(3) NULL,
    ADD COLUMN `totpLastStep` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `totpPendingSecret` VARCHAR(500) NULL,
    ADD COLUMN `totpSecret` VARCHAR(500) NULL;

-- AlterTable
ALTER TABLE `DailyTodoItem` ADD COLUMN `taskId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `DailyTodoItem_taskId_idx` ON `DailyTodoItem`(`taskId`);

-- AddForeignKey
ALTER TABLE `DailyTodoItem` ADD CONSTRAINT `DailyTodoItem_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

