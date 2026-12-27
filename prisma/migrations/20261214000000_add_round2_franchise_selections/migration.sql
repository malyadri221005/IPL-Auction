-- CreateTable round2_franchise_selections
CREATE TABLE IF NOT EXISTS `round2_franchise_selections` (
    `id` VARCHAR(191) NOT NULL,
    `room_code` VARCHAR(6) NOT NULL,
    `participant_id` VARCHAR(191) NOT NULL,
    `franchise_id` VARCHAR(32) NOT NULL,
    `franchise_name` VARCHAR(100) NOT NULL,
    `franchise_code` VARCHAR(10) NOT NULL,
    `selected_player_ids` JSON NOT NULL,
    `selected_count` INTEGER NOT NULL DEFAULT 0,
    `is_confirmed` BOOLEAN NOT NULL DEFAULT false,
    `confirmed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `round2_franchise_selections_room_code_franchise_id_key`(`room_code`, `franchise_id`),
    INDEX `round2_franchise_selections_room_code_idx`(`room_code`),
    PRIMARY KEY (`id`),
    CONSTRAINT `round2_franchise_selections_room_code_fkey` FOREIGN KEY (`room_code`) REFERENCES `rooms`(`room_code`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
