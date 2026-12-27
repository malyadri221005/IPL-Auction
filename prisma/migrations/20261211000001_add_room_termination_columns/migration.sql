-- Align rooms table migration history with existing schema.prisma termination columns (idempotent for drifted DBs)
SET @col_reason = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rooms' AND COLUMN_NAME = 'termination_reason'
);
SET @sql_reason = IF(@col_reason = 0, 'ALTER TABLE `rooms` ADD COLUMN `termination_reason` VARCHAR(64) NULL', 'SELECT 1');
PREPARE stmt_reason FROM @sql_reason;
EXECUTE stmt_reason;
DEALLOCATE PREPARE stmt_reason;

SET @col_at = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rooms' AND COLUMN_NAME = 'terminated_at'
);
SET @sql_at = IF(@col_at = 0, 'ALTER TABLE `rooms` ADD COLUMN `terminated_at` DATETIME(3) NULL', 'SELECT 1');
PREPARE stmt_at FROM @sql_at;
EXECUTE stmt_at;
DEALLOCATE PREPARE stmt_at;

SET @col_sys = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rooms' AND COLUMN_NAME = 'terminated_by_system'
);
SET @sql_sys = IF(@col_sys = 0, 'ALTER TABLE `rooms` ADD COLUMN `terminated_by_system` BOOLEAN NOT NULL DEFAULT false', 'SELECT 1');
PREPARE stmt_sys FROM @sql_sys;
EXECUTE stmt_sys;
DEALLOCATE PREPARE stmt_sys;
