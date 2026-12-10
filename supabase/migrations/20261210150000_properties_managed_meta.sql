-- Structured managed-property business fields (alongside legacy HTML marker in description).

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS managed_meta jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN properties.managed_meta IS
  'Managed-property operational/finance metadata. Legacy embed in description remains supported; do not drop.';

CREATE INDEX IF NOT EXISTS properties_managed_meta_gin ON properties USING gin (managed_meta);