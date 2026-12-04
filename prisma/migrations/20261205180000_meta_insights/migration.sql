-- AlterTable
ALTER TABLE "ClientReport" ADD COLUMN "data" TEXT;

-- CreateTable
CREATE TABLE "MetaAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currency" TEXT,
    "followers" INTEGER,
    "totals" TEXT,
    "syncedAt" DATETIME,
    "syncStartedAt" DATETIME,
    "syncError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MetaAsset_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MetaCampaign" (
    "assetId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "objective" TEXT,
    "status" TEXT,
    "dailyBudget" REAL,
    "lifetimeBudget" REAL,

    PRIMARY KEY ("assetId", "externalId"),
    CONSTRAINT "MetaCampaign_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MetaAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MetaAdDay" (
    "assetId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "spend" REAL NOT NULL,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "linkClicks" INTEGER NOT NULL DEFAULT 0,
    "leads" INTEGER NOT NULL DEFAULT 0,
    "conversations" INTEGER NOT NULL DEFAULT 0,
    "purchases" INTEGER NOT NULL DEFAULT 0,
    "purchaseValue" REAL NOT NULL DEFAULT 0,

    PRIMARY KEY ("assetId", "campaignId", "date"),
    CONSTRAINT "MetaAdDay_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MetaAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IgDay" (
    "assetId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "followers" INTEGER,
    "reach" INTEGER,

    PRIMARY KEY ("assetId", "date"),
    CONSTRAINT "IgDay_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MetaAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IgMedia" (
    "assetId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "caption" TEXT,
    "permalink" TEXT,
    "postedAt" DATETIME NOT NULL,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "views" INTEGER,
    "reach" INTEGER,
    "saves" INTEGER,
    "shares" INTEGER,
    "interactions" INTEGER,

    PRIMARY KEY ("assetId", "externalId"),
    CONSTRAINT "IgMedia_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MetaAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "MetaAsset_clientId_idx" ON "MetaAsset"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "MetaAsset_kind_externalId_key" ON "MetaAsset"("kind", "externalId");

-- CreateIndex
CREATE INDEX "MetaAdDay_assetId_date_idx" ON "MetaAdDay"("assetId", "date");

-- CreateIndex
CREATE INDEX "IgMedia_assetId_postedAt_idx" ON "IgMedia"("assetId", "postedAt");

