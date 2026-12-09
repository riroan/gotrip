-- AlterTable: 2단계 인증(TOTP). null = 꺼짐.
ALTER TABLE `User` ADD COLUMN `totpSecret` VARCHAR(64) NULL,
    ADD COLUMN `totpPendingSecret` VARCHAR(64) NULL;
