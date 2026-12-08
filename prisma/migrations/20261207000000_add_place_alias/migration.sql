-- AlterTable: Place 별명 — 목록·지도에서 name 대신 표시
ALTER TABLE `Place` ADD COLUMN `alias` VARCHAR(100) NULL;
