-- AlterTable
ALTER TABLE `Channel` ADD COLUMN `clientId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `ChannelMember` ADD COLUMN `byTeam` BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX `Channel_clientId_key` ON `Channel`(`clientId`);

-- AddForeignKey
ALTER TABLE `Channel` ADD CONSTRAINT `Channel_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

