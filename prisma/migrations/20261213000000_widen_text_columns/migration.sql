-- 입력 검증(zod)이 허용하는 길이보다 DB 칸이 짧아(기본 VARCHAR(191)) 그 사이 길이를 넣으면 500 이 나던 것.
-- 예: 일정의 '링크'에 구글 지도 전체 주소(191자 넘기 쉬움), 긴 주소·이름·준비물.
ALTER TABLE `Place` MODIFY `name` VARCHAR(255) NOT NULL, MODIFY `address` VARCHAR(500) NULL, MODIFY `link` VARCHAR(500) NULL;
ALTER TABLE `ChecklistItem` MODIFY `text` VARCHAR(255) NOT NULL;
ALTER TABLE `Booking` MODIFY `title` VARCHAR(255) NOT NULL, MODIFY `location` VARCHAR(500) NULL;
ALTER TABLE `DayItem` MODIFY `memo` TEXT NULL;
