-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `autoCheckOut` VARCHAR(191) NOT NULL DEFAULT '18:45';

-- AlterTable
ALTER TABLE `DailyTodoItem` ADD COLUMN `carriedFrom` DATETIME(3) NULL;

