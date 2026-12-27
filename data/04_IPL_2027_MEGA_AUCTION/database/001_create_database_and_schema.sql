-- Safe, idempotent creation script for the isolated `mega_auction_2027` database.
-- NEVER drops or alters any existing database or table.

CREATE DATABASE IF NOT EXISTS `mega_auction_2027`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `mega_auction_2027`;

CREATE TABLE IF NOT EXISTS `mega_auction_2027_teams` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `team_code` VARCHAR(10) NOT NULL,
  `team_name` VARCHAR(100) NOT NULL,
  `official_team_url` VARCHAR(500) NOT NULL,
  `auction_team_url` VARCHAR(500) NULL,
  `official_total_players` INT NULL,
  `official_players_bought` INT NULL,
  `official_capped` INT NULL,
  `official_uncapped` INT NULL,
  `official_overseas` INT NULL,
  `purse_total_cr` DECIMAL(10, 2) NULL,
  `purse_spent_cr` DECIMAL(10, 2) NULL,
  `retained_spent_cr` DECIMAL(10, 2) NULL,
  `purse_remaining_cr` DECIMAL(10, 2) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `mega_auction_2027_teams_team_code_key` (`team_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mega_auction_2027_players` (
  `id` VARCHAR(64) NOT NULL,
  `official_player_uuid` VARCHAR(64) NULL,
  `official_cricviz_id` VARCHAR(32) NULL,
  `player_name` VARCHAR(150) NOT NULL,
  `normalized_name` VARCHAR(150) NOT NULL,
  `nationality` VARCHAR(80) NULL,
  `player_role` VARCHAR(60) NULL,
  `is_overseas` BOOLEAN NULL,
  `is_capped` BOOLEAN NULL,
  `age` INT NULL,
  `jersey_number` VARCHAR(16) NULL,
  `profile_url` VARCHAR(500) NULL,
  `shortlist_auction_id` VARCHAR(32) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `mega_auction_2027_players_official_player_uuid_key` (`official_player_uuid`),
  INDEX `mega_auction_2027_players_normalized_name_idx` (`normalized_name`),
  INDEX `mega_auction_2027_players_player_name_idx` (`player_name`),
  INDEX `mega_auction_2027_players_is_overseas_idx` (`is_overseas`),
  INDEX `mega_auction_2027_players_shortlist_auction_id_idx` (`shortlist_auction_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mega_auction_2027_squad_members` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `player_id` VARCHAR(64) NOT NULL,
  `team_id` INT NOT NULL,
  `membership_type` ENUM('RETAINED', 'AUCTION_PURCHASED', 'TRADED', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
  `official_status_label` VARCHAR(60) NULL,
  `price_cr` DECIMAL(10, 2) NULL,
  `price_display` VARCHAR(40) NULL,
  `is_captain` BOOLEAN NOT NULL DEFAULT FALSE,
  `is_wicket_keeper` BOOLEAN NOT NULL DEFAULT FALSE,
  `source_url` VARCHAR(500) NOT NULL,
  `scraped_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `mega_auction_2027_squad_members_player_id_team_id_key` (`player_id`, `team_id`),
  INDEX `mega_auction_2027_squad_members_team_id_idx` (`team_id`),
  INDEX `mega_auction_2027_squad_members_player_id_idx` (`player_id`),
  INDEX `mega_auction_2027_squad_members_membership_type_idx` (`membership_type`),
  CONSTRAINT `mega_auction_2027_squad_members_player_id_fkey`
    FOREIGN KEY (`player_id`) REFERENCES `mega_auction_2027_players` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `mega_auction_2027_squad_members_team_id_fkey`
    FOREIGN KEY (`team_id`) REFERENCES `mega_auction_2027_teams` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mega_auction_2027_auction_results` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `player_id` VARCHAR(64) NOT NULL,
  `auction_status` ENUM('SOLD', 'UNSOLD') NOT NULL,
  `winning_team_id` INT NULL,
  `previous_team_code` VARCHAR(10) NULL,
  `base_price` DECIMAL(10, 2) NULL,
  `base_price_display` VARCHAR(40) NULL,
  `sold_price` DECIMAL(10, 2) NULL,
  `sold_price_display` VARCHAR(40) NULL,
  `rtm_used` BOOLEAN NOT NULL DEFAULT FALSE,
  `set_number` INT NULL,
  `lot_number` INT NULL,
  `auction_year` INT NOT NULL DEFAULT 2027,
  `source_url` VARCHAR(500) NOT NULL,
  `scraped_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `mega_auction_2027_auction_results_player_id_auction_year_key` (`player_id`, `auction_year`),
  INDEX `mega_auction_2027_auction_results_auction_status_idx` (`auction_status`),
  INDEX `mega_auction_2027_auction_results_winning_team_id_idx` (`winning_team_id`),
  INDEX `mega_auction_2027_auction_results_auction_year_idx` (`auction_year`),
  CONSTRAINT `mega_auction_2027_auction_results_player_id_fkey`
    FOREIGN KEY (`player_id`) REFERENCES `mega_auction_2027_players` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `mega_auction_2027_auction_results_winning_team_id_fkey`
    FOREIGN KEY (`winning_team_id`) REFERENCES `mega_auction_2027_teams` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mega_auction_2027_scrape_runs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `completed_at` DATETIME(3) NULL,
  `status` VARCHAR(32) NOT NULL,
  `total_teams` INT NOT NULL DEFAULT 0,
  `total_squad_players` INT NOT NULL DEFAULT 0,
  `total_auction_purchases` INT NOT NULL DEFAULT 0,
  `total_unsold_players` INT NOT NULL DEFAULT 0,
  `errors` JSON NULL,
  `source_metadata` JSON NULL,
  PRIMARY KEY (`id`),
  INDEX `mega_auction_2027_scrape_runs_status_idx` (`status`),
  INDEX `mega_auction_2027_scrape_runs_started_at_idx` (`started_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
