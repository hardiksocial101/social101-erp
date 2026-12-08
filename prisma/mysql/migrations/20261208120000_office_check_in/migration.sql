-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `earliestInTime` VARCHAR(191) NOT NULL DEFAULT '09:30',
    ADD COLUMN `locationCheckIn` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `officeLat` DOUBLE NULL,
    ADD COLUMN `officeLng` DOUBLE NULL,
    ADD COLUMN `officeRadius` INTEGER NOT NULL DEFAULT 200;

-- AlterTable
ALTER TABLE `AttendanceRecord` ADD COLUMN `checkInAccuracy` DOUBLE NULL,
    ADD COLUMN `checkInAway` VARCHAR(191) NULL,
    ADD COLUMN `checkInDistance` INTEGER NULL,
    ADD COLUMN `checkInLat` DOUBLE NULL,
    ADD COLUMN `checkInLng` DOUBLE NULL;

