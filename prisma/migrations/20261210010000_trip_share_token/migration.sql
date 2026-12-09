-- AlterTable: 읽기 전용 공유 링크 토큰 (null = 공유 안 함)
ALTER TABLE `Trip` ADD COLUMN `shareToken` VARCHAR(64) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Trip_shareToken_key` ON `Trip`(`shareToken`);
