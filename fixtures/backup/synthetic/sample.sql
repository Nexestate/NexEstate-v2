-- NEXESTATE_S4_SYNTHETIC — dev fixture only, not production data
-- WP-BACKUP Wave 2 isolated restore drill · project ynpdtbgmbunntckqmcaf (docs target)

DROP TABLE IF EXISTS synthetic_backup_probe CASCADE;
DROP TABLE IF EXISTS synthetic_schema_migrations CASCADE;

CREATE TABLE synthetic_backup_probe (
  id uuid PRIMARY KEY,
  note text NOT NULL DEFAULT 'synthetic'
);

INSERT INTO synthetic_backup_probe (id, note) VALUES
  ('00000000-0000-4000-8000-000000000001', 'synthetic-row-1'),
  ('00000000-0000-4000-8000-000000000002', 'synthetic-row-2');

CREATE TABLE synthetic_schema_migrations (
  version text PRIMARY KEY
);

INSERT INTO synthetic_schema_migrations (version) VALUES ('synthetic_wave2_fixture');

ALTER TABLE synthetic_backup_probe ENABLE ROW LEVEL SECURITY;

CREATE POLICY synthetic_probe_deny_public ON synthetic_backup_probe
  FOR ALL
  USING (false);

CREATE POLICY synthetic_probe_allow_postgres ON synthetic_backup_probe
  FOR ALL
  TO postgres
  USING (true)
  WITH CHECK (true);