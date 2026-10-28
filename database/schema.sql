-- Direito em Rede - modelo relacional inicial
-- Compatível com SQLite. Para MySQL, use VARCHAR no lugar de TEXT quando desejado.

CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  violation_type TEXT NOT NULL,
  platform_category TEXT NOT NULL,
  age_range TEXT NOT NULL,
  internet_period TEXT NOT NULL,
  usage_reasons TEXT NOT NULL,
  most_used_apps TEXT NOT NULL,
  knows_reporting_channels TEXT NOT NULL,
  sought_support TEXT NOT NULL,
  prior_rights_knowledge TEXT NOT NULL DEFAULT 'nao-informado',
  liked_site TEXT NOT NULL DEFAULT 'nao-informado',
  site_rating INTEGER NOT NULL DEFAULT 0,
  impact_level TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_reports_created_at ON reports (created_at);
CREATE INDEX idx_reports_violation_type ON reports (violation_type);

