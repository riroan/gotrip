-- CreateTable: 새로 만드는 요청의 중복 방지 (답을 못 받고 다시 보낸 것을 두 번 만들지 않게)
CREATE TABLE `OnceKey` (
    `userId` INTEGER NOT NULL,
    `key` VARCHAR(64) NOT NULL,
    `result` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`userId`, `key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `OnceKey` ADD CONSTRAINT `OnceKey_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
