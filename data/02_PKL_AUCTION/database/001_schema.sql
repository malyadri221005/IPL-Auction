-- Safe, idempotent schema script for Dataset 02: `pkl_auction`.
-- NEVER drops, alters, or references any IPL database.

CREATE DATABASE IF NOT EXISTS `pkl_auction`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `pkl_auction`;

CREATE TABLE IF NOT EXISTS `pkl_teams` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `team_code` VARCHAR(10) NOT NULL,
  `team_name` VARCHAR(100) NOT NULL,
  `primary_color` VARCHAR(16) NULL,
  `secondary_color` VARCHAR(16) NULL,
  `season_stats_json` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `pkl_teams_team_code_key` (`team_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `pkl_players` (
  `id` VARCHAR(64) NOT NULL,
  `official_profile_id` VARCHAR(64) NULL,
  `player_name` VARCHAR(150) NOT NULL,
  `normalized_name` VARCHAR(150) NOT NULL,
  `team_id` INT NULL,
  `role` VARCHAR(60) NOT NULL,
  `position_detail` VARCHAR(60) NULL,
  `nationality` VARCHAR(80) NULL,
  `is_overseas` BOOLEAN NOT NULL DEFAULT FALSE,
  `tier` VARCHAR(16) NULL,
  `category` VARCHAR(32) NULL,
  `base_price_inr` BIGINT NULL,
  `jersey_number` INT NULL,
  `profile_url` VARCHAR(500) NULL,
  `data_status` VARCHAR(40) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `pkl_players_official_profile_id_key` (`official_profile_id`),
  INDEX `pkl_players_normalized_name_idx` (`normalized_name`),
  INDEX `pkl_players_team_id_idx` (`team_id`),
  INDEX `pkl_players_role_idx` (`role`),
  CONSTRAINT `pkl_players_team_id_fkey`
    FOREIGN KEY (`team_id`) REFERENCES `pkl_teams` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `pkl_player_stats` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `player_id` VARCHAR(64) NOT NULL,
  `season` VARCHAR(32) NOT NULL,
  `stats_json` JSON NOT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `pkl_player_stats_player_id_season_key` (`player_id`, `season`),
  CONSTRAINT `pkl_player_stats_player_id_fkey`
    FOREIGN KEY (`player_id`) REFERENCES `pkl_players` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
