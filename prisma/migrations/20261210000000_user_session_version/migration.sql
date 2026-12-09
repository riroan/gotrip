-- AlterTable: 세션 무효화용 버전. 기존 토큰(ver 없음)은 0 으로 취급되어 그대로 유효.
ALTER TABLE `User` ADD COLUMN `sessionVersion` INTEGER NOT NULL DEFAULT 0;
