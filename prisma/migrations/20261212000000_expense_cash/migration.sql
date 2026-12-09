-- AlterTable: 경비 현금 결제 여부
ALTER TABLE `Expense` ADD COLUMN `cash` BOOLEAN NOT NULL DEFAULT false;
