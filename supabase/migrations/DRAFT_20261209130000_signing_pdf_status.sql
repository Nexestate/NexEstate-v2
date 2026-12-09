-- DRAFT ONLY — signing PDF status columns (local). Target prod ynpdtbgmbunntckqmcaf — owner approval required.
-- Does not change signatures or agreement content; tracks PDF generation separately from signature status.

ALTER TABLE signing_links
  ADD COLUMN IF NOT EXISTS pdf_generation_status text
    CHECK (pdf_generation_status IN ('pending', 'ready', 'failed', 'unchanged')),
  ADD COLUMN IF NOT EXISTS pdf_generation_error text,
  ADD COLUMN IF NOT EXISTS pdf_generated_at timestamptz;

COMMENT ON COLUMN signing_links.pdf_generation_status IS 'Separate from status=signed; ready when PDF stored, failed when signature saved but PDF not produced.';