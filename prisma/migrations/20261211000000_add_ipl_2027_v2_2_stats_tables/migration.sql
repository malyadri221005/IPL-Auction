-- CreateTable ipl_2027_player_stats
CREATE TABLE IF NOT EXISTS `ipl_2027_player_stats` (
    `auction_id` VARCHAR(16) NOT NULL,
    `mini_id` VARCHAR(32) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `country` VARCHAR(80) NOT NULL,
    `role` VARCHAR(32) NOT NULL,
    `state_association` VARCHAR(32) NULL,
    `data_status` VARCHAR(32) NOT NULL,
    `verification_confidence` VARCHAR(32) NOT NULL,
    `is_strict_verified` BOOLEAN NOT NULL DEFAULT false,
    `strict_verified_competitions` JSON NOT NULL,
    `high_confidence_competitions` JSON NOT NULL,
    `source_count` INTEGER NOT NULL DEFAULT 0,
    `competitions` JSON NOT NULL,
    `overall_2026` JSON NULL,
    `last_tournament` JSON NULL,
    `partial_reasons` JSON NOT NULL,
    `dataset_version` VARCHAR(32) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ipl_2027_player_stats_mini_id_key`(`mini_id`),
    INDEX `ipl_2027_player_stats_name_idx`(`name`),
    INDEX `ipl_2027_player_stats_verification_confidence_idx`(`verification_confidence`),
    INDEX `ipl_2027_player_stats_data_status_idx`(`data_status`),
    PRIMARY KEY (`auction_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable ipl_2027_competition_records
CREATE TABLE IF NOT EXISTS `ipl_2027_competition_records` (
    `id` VARCHAR(191) NOT NULL,
    `auction_id` VARCHAR(16) NOT NULL,
    `competition` VARCHAR(120) NOT NULL,
    `season` VARCHAR(32) NOT NULL,
    `competition_type` VARCHAR(64) NOT NULL,
    `source_type` VARCHAR(32) NOT NULL,
    `confidence` VARCHAR(32) NOT NULL,
    `source_player_id` VARCHAR(128) NULL,
    `source_url` VARCHAR(500) NULL,
    `source_ref` VARCHAR(500) NULL,
    `team` VARCHAR(120) NULL,
    `first_date` VARCHAR(16) NULL,
    `last_date` VARCHAR(16) NULL,
    `date_precision` VARCHAR(32) NOT NULL,
    `matches` INTEGER NULL,
    `batting` JSON NULL,
    `bowling` JSON NULL,
    `fielding` JSON NULL,

    UNIQUE INDEX `ipl_2027_competition_records_auction_id_competition_season_key`(`auction_id`, `competition`, `season`),
    INDEX `ipl_2027_competition_records_auction_id_idx`(`auction_id`),
    INDEX `ipl_2027_competition_records_confidence_idx`(`confidence`),
    PRIMARY KEY (`id`),
    CONSTRAINT `ipl_2027_competition_records_auction_id_fkey` FOREIGN KEY (`auction_id`) REFERENCES `ipl_2027_player_stats`(`auction_id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
