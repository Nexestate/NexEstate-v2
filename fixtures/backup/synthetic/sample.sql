-- NEXESTATE_S4_SYNTHETIC — dev fixture only, not production data
-- WP-BACKUP S4 restore drill · project ynpdtbgmbunntckqmcaf (docs target)
CREATE TABLE IF NOT EXISTS synthetic_backup_probe (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  note text NOT NULL DEFAULT 'synthetic'
);