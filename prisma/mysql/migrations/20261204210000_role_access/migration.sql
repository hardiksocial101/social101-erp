-- AlterTable
ALTER TABLE `CompanySettings` ADD COLUMN `moduleAccess` TEXT NULL;

-- Accountant and BD Executive become sign-in roles; they used to be team roles.
UPDATE `User` SET `role` = 'ACCOUNTANT' WHERE `role` <> 'ADMIN' AND `id` IN (SELECT `userId` FROM `Employee` WHERE `jobRole` = 'ACCOUNTANT');
UPDATE `User` SET `role` = 'BD_EXECUTIVE' WHERE `role` <> 'ADMIN' AND `id` IN (SELECT `userId` FROM `Employee` WHERE `jobRole` = 'SALES');
UPDATE `Employee` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
UPDATE `LearningModule` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
UPDATE `Resource` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
UPDATE `Task` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
UPDATE `Kpi` SET `jobRole` = NULL WHERE `jobRole` IN ('ACCOUNTANT', 'SALES');
