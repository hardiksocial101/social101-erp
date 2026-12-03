-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "totpSecret" TEXT,
    "totpPendingSecret" TEXT,
    "totpEnabledAt" DATETIME,
    "totpLastStep" INTEGER NOT NULL DEFAULT 0,
    "backupCodes" TEXT,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "new_User" ("createdAt", "email", "id", "passwordHash", "role", "status", "updatedAt") SELECT "createdAt", "email", "id", "passwordHash", "role", "status", "updatedAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "User_role_idx" ON "User"("role");
CREATE TABLE "new_DailyTodoItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "todoListId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL DEFAULT 0,
    "taskId" TEXT,
    CONSTRAINT "DailyTodoItem_todoListId_fkey" FOREIGN KEY ("todoListId") REFERENCES "DailyTodoList" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DailyTodoItem_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_DailyTodoItem" ("completed", "description", "id", "order", "todoListId") SELECT "completed", "description", "id", "order", "todoListId" FROM "DailyTodoItem";
DROP TABLE "DailyTodoItem";
ALTER TABLE "new_DailyTodoItem" RENAME TO "DailyTodoItem";
CREATE INDEX "DailyTodoItem_todoListId_idx" ON "DailyTodoItem"("todoListId");
CREATE INDEX "DailyTodoItem_taskId_idx" ON "DailyTodoItem"("taskId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

