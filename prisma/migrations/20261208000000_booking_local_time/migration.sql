-- AlterTable: Booking 시각을 벽시계(티켓 현지 시각)로 저장하는지 여부. 기존 행은 false(예전 방식) 유지.
ALTER TABLE `Booking` ADD COLUMN `localTime` BOOLEAN NOT NULL DEFAULT false;
