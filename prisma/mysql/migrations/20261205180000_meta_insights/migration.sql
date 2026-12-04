-- AlterTable
ALTER TABLE `ClientReport` ADD COLUMN `data` MEDIUMTEXT NULL;

-- CreateTable
CREATE TABLE `MetaAsset` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `externalId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `currency` VARCHAR(191) NULL,
    `followers` INTEGER NULL,
    `totals` TEXT NULL,
    `syncedAt` DATETIME(3) NULL,
    `syncStartedAt` DATETIME(3) NULL,
    `syncError` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MetaAsset_clientId_idx`(`clientId`),
    UNIQUE INDEX `MetaAsset_kind_externalId_key`(`kind`, `externalId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MetaCampaign` (
    `assetId` VARCHAR(191) NOT NULL,
    `externalId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `objective` VARCHAR(191) NULL,
    `status` VARCHAR(191) NULL,
    `dailyBudget` DOUBLE NULL,
    `lifetimeBudget` DOUBLE NULL,

    PRIMARY KEY (`assetId`, `externalId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MetaAdDay` (
    `assetId` VARCHAR(191) NOT NULL,
    `campaignId` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `spend` DOUBLE NOT NULL,
    `impressions` INTEGER NOT NULL DEFAULT 0,
    `clicks` INTEGER NOT NULL DEFAULT 0,
    `linkClicks` INTEGER NOT NULL DEFAULT 0,
    `leads` INTEGER NOT NULL DEFAULT 0,
    `conversations` INTEGER NOT NULL DEFAULT 0,
    `purchases` INTEGER NOT NULL DEFAULT 0,
    `purchaseValue` DOUBLE NOT NULL DEFAULT 0,

    INDEX `MetaAdDay_assetId_date_idx`(`assetId`, `date`),
    PRIMARY KEY (`assetId`, `campaignId`, `date`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IgDay` (
    `assetId` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `followers` INTEGER NULL,
    `reach` INTEGER NULL,

    PRIMARY KEY (`assetId`, `date`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `IgMedia` (
    `assetId` VARCHAR(191) NOT NULL,
    `externalId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `caption` TEXT NULL,
    `permalink` TEXT NULL,
    `postedAt` DATETIME(3) NOT NULL,
    `likes` INTEGER NOT NULL DEFAULT 0,
    `comments` INTEGER NOT NULL DEFAULT 0,
    `views` INTEGER NULL,
    `reach` INTEGER NULL,
    `saves` INTEGER NULL,
    `shares` INTEGER NULL,
    `interactions` INTEGER NULL,

    INDEX `IgMedia_assetId_postedAt_idx`(`assetId`, `postedAt`),
    PRIMARY KEY (`assetId`, `externalId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MetaAsset` ADD CONSTRAINT `MetaAsset_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MetaCampaign` ADD CONSTRAINT `MetaCampaign_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `MetaAsset`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MetaAdDay` ADD CONSTRAINT `MetaAdDay_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `MetaAsset`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IgDay` ADD CONSTRAINT `IgDay_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `MetaAsset`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `IgMedia` ADD CONSTRAINT `IgMedia_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `MetaAsset`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

