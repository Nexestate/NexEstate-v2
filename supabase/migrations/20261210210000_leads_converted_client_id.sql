-- Link converted leads to clients without duplicating contacts.
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS converted_client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_leads_converted_client ON public.leads(converted_client_id)
  WHERE converted_client_id IS NOT NULL;

COMMENT ON COLUMN public.leads.converted_client_id IS 'Set when lead is converted to an existing or new client row.';