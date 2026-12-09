-- AlterTable: 여행 예산 (선택)
ALTER TABLE `Trip` ADD COLUMN `budgetAmount` DOUBLE NULL,
    ADD COLUMN `budgetCurrency` VARCHAR(3) NULL;
