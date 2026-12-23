-- AlterTable: 항목별 예산 — {"food":90000,"stay":250000} (예산 통화, 여행 전체 금액)
ALTER TABLE `Trip` ADD COLUMN `budgetPlan` VARCHAR(500) NULL;
