-- Versão do modelo para MySQL 8+

CREATE DATABASE IF NOT EXISTS direito_em_rede
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE direito_em_rede;

CREATE TABLE IF NOT EXISTS reports (
  id CHAR(36) PRIMARY KEY,
  violation_type VARCHAR(40) NOT NULL,
  platform_category VARCHAR(40) NOT NULL,
  age_range VARCHAR(20) NOT NULL,
  internet_period VARCHAR(20) NOT NULL,
  usage_reasons JSON NOT NULL,
  most_used_apps JSON NOT NULL,
  knows_reporting_channels VARCHAR(30) NOT NULL,
  sought_support VARCHAR(30) NOT NULL,
  impact_level VARCHAR(20) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX idx_reports_created_at (created_at),
  INDEX idx_reports_violation_type (violation_type)
);

