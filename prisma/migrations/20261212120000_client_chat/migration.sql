-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Channel" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "name" TEXT,
    "topic" TEXT,
    "uniqueKey" TEXT,
    "clientId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessageAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Channel_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Channel" ("createdAt", "id", "kind", "lastMessageAt", "name", "topic", "uniqueKey") SELECT "createdAt", "id", "kind", "lastMessageAt", "name", "topic", "uniqueKey" FROM "Channel";
DROP TABLE "Channel";
ALTER TABLE "new_Channel" RENAME TO "Channel";
CREATE UNIQUE INDEX "Channel_uniqueKey_key" ON "Channel"("uniqueKey");
CREATE UNIQUE INDEX "Channel_clientId_key" ON "Channel"("clientId");
CREATE TABLE "new_ChannelMember" (
    "channelId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "lastReadAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "typingAt" DATETIME,
    "byTeam" BOOLEAN NOT NULL DEFAULT false,

    PRIMARY KEY ("channelId", "employeeId"),
    CONSTRAINT "ChannelMember_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "Channel" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChannelMember_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ChannelMember" ("channelId", "employeeId", "lastReadAt", "typingAt") SELECT "channelId", "employeeId", "lastReadAt", "typingAt" FROM "ChannelMember";
DROP TABLE "ChannelMember";
ALTER TABLE "new_ChannelMember" RENAME TO "ChannelMember";
CREATE INDEX "ChannelMember_employeeId_idx" ON "ChannelMember"("employeeId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

