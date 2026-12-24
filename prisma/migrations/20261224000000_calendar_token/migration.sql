-- AlterTable: 캘린더 구독 주소(/cal/<token>) 토큰 — 계정마다 하나, null = 꺼짐
ALTER TABLE `User` ADD COLUMN `calendarToken` VARCHAR(64) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `User_calendarToken_key` ON `User`(`calendarToken`);
