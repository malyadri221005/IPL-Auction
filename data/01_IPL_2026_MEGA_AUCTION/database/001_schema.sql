-- Safe, idempotent schema script for Dataset 01: `ipl_2026_mega_auction`.
-- NEVER drops, alters, or references `ipl_auction` or any other database.

CREATE DATABASE IF NOT EXISTS `ipl_2026_mega_auction`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `ipl_2026_mega_auction`;

CREATE TABLE IF NOT EXISTS `ipl_2026_teams` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `team_code` VARCHAR(10) NOT NULL,
  `team_name` VARCHAR(100) NOT NULL,
  `color_hex` VARCHAR(16) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `ipl_2026_teams_team_code_key` (`team_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ipl_2026_players` (
  `id` VARCHAR(64) NOT NULL,
  `player_name` VARCHAR(150) NOT NULL,
  `normalized_name` VARCHAR(150) NOT NULL,
  `country` VARCHAR(80) NULL,
  `role` VARCHAR(60) NULL,
  `is_overseas` BOOLEAN NOT NULL DEFAULT FALSE,
  `is_capped` BOOLEAN NULL,
  `tier` VARCHAR(16) NULL,
  `base_price_inr` BIGINT NULL,
  `jersey_number` INT NULL,
  `team_id` INT NULL,
  `source_ref` VARCHAR(255) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `ipl_2026_players_normalized_name_idx` (`normalized_name`),
  INDEX `ipl_2026_players_team_id_idx` (`team_id`),
  CONSTRAINT `ipl_2026_players_team_id_fkey`
    FOREIGN KEY (`team_id`) REFERENCES `ipl_2026_teams` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ipl_2026_player_stats` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `player_id` VARCHAR(64) NOT NULL,
  `scope` VARCHAR(32) NOT NULL,
  `matches` INT NULL,
  `batting_json` JSON NULL,
  `bowling_json` JSON NULL,
  `source_file` VARCHAR(255) NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `ipl_2026_player_stats_player_id_scope_key` (`player_id`, `scope`),
  CONSTRAINT `ipl_2026_player_stats_player_id_fkey`
    FOREIGN KEY (`player_id`) REFERENCES `ipl_2026_players` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
