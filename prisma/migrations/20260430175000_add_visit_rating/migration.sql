-- AlterTable: 여행 기록 v2 — DayItem 에 방문 시각·별점 추가
ALTER TABLE `DayItem` ADD COLUMN `visitedAt` DATETIME(3) NULL;
ALTER TABLE `DayItem` ADD COLUMN `rating` INTEGER NULL;
