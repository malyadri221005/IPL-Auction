-- Additive, data-safe migration for Elite Bid Challenge (IPL Mega Auction ONLY)
-- Does not modify, drop, or reset any existing tables or records.

CREATE TABLE IF NOT EXISTS `elite_bid_challenges` (
  `id` VARCHAR(191) NOT NULL,
  `challenge_id` VARCHAR(80) NOT NULL,
  `room_code` VARCHAR(6) NOT NULL,
  `player_id` VARCHAR(64) NOT NULL,
  `status` VARCHAR(24) NOT NULL,
  `trigger_live_bid` BIGINT NOT NULL,
  `original_bidder_id` VARCHAR(191) NULL,
  `floor_bid` BIGINT NOT NULL,
  `tie_breaker_round` INT NOT NULL DEFAULT 0,
  `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `deadline_at` DATETIME(3) NOT NULL,
  `winner_participant_id` VARCHAR(191) NULL,
  `winner_franchise_code` VARCHAR(16) NULL,
  `winning_amount` BIGINT NULL,
  `resolved_at` DATETIME(3) NULL,
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `elite_bid_challenges_challenge_id_key` (`challenge_id`),
  UNIQUE INDEX `elite_bid_challenges_room_code_player_id_key` (`room_code`, `player_id`),
  INDEX `elite_bid_challenges_room_code_idx` (`room_code`),
  INDEX `elite_bid_challenges_status_idx` (`status`),
  CONSTRAINT `elite_bid_challenges_room_code_fkey`
    FOREIGN KEY (`room_code`) REFERENCES `rooms`(`room_code`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `elite_bid_submissions` (
  `id` VARCHAR(191) NOT NULL,
  `challenge_id` VARCHAR(80) NOT NULL,
  `room_code` VARCHAR(6) NOT NULL,
  `player_id` VARCHAR(64) NOT NULL,
  `participant_id` VARCHAR(191) NOT NULL,
  `franchise_id` VARCHAR(64) NULL,
  `franchise_name` VARCHAR(100) NOT NULL,
  `franchise_code` VARCHAR(16) NOT NULL,
  `round_number` INT NOT NULL DEFAULT 0,
  `submission_type` VARCHAR(16) NOT NULL,
  `amount` BIGINT NULL,
  `is_valid` BOOLEAN NOT NULL DEFAULT true,
  `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `uq_elite_sub_challenge_part_round`
    (`challenge_id`, `participant_id`, `round_number`),
  INDEX `elite_bid_submissions_room_code_player_id_idx` (`room_code`, `player_id`),
  INDEX `elite_bid_submissions_challenge_id_idx` (`challenge_id`),
  CONSTRAINT `elite_bid_submissions_challenge_id_fkey`
    FOREIGN KEY (`challenge_id`) REFERENCES `elite_bid_challenges`(`challenge_id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
