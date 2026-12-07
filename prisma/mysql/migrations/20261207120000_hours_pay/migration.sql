-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `leaveFrom` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `AttendanceRecord` ADD COLUMN `lastActiveAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `LeaveType` ADD COLUMN `active` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `monthlyDays` DOUBLE NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE `LeaveAllowance` (
    `id` VARCHAR(191) NOT NULL,
    `employeeId` VARCHAR(191) NOT NULL,
    `leaveTypeId` VARCHAR(191) NOT NULL,
    `monthlyDays` DOUBLE NOT NULL,

    INDEX `LeaveAllowance_leaveTypeId_idx`(`leaveTypeId`),
    UNIQUE INDEX `LeaveAllowance_employeeId_leaveTypeId_key`(`employeeId`, `leaveTypeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `LeaveAllowance` ADD CONSTRAINT `LeaveAllowance_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveAllowance` ADD CONSTRAINT `LeaveAllowance_leaveTypeId_fkey` FOREIGN KEY (`leaveTypeId`) REFERENCES `LeaveType`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Leave is now Casual and Sick only, one paid day of each a month.
UPDATE `LeaveType` SET `active` = false WHERE `code` NOT IN ('CL', 'SL');
