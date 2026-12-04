-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `moduleAccess` TEXT NULL;

-- AlterTable
ALTER TABLE `DocumentIssue` ADD COLUMN `hasPay` BOOLEAN NOT NULL DEFAULT false;


-- Accountant and BD Executive become sign-in roles; they used to be team roles.
UPDATE `User` SET `role` = 'ACCOUNTANT' WHERE `role` <> 'ADMIN' AND `id` IN (SELECT `userId` FROM `Employee` WHERE `jobRole` = 'ACCOUNTANT');
UPDATE `User` SET `role` = 'BD_EXECUTIVE' WHERE `role` <> 'ADMIN' AND `id` IN (SELECT `userId` FROM `Employee` WHERE `jobRole` = 'SALES');
UPDATE `Employee` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
UPDATE `LearningModule` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
UPDATE `Resource` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
UPDATE `Task` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
UPDATE `Kpi` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');

-- Letters already issued that talk about pay are treated as salary letters.
UPDATE `DocumentIssue` SET `hasPay` = true WHERE `documentId` IN (SELECT `id` FROM `Document` WHERE `category` = 'LETTER') AND (`renderedBody` LIKE '%salary%' OR `documentId` IN (SELECT `id` FROM `Document` WHERE `body` LIKE '%Salary}}%'));
