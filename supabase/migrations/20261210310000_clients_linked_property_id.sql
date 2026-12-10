-- Align clients with CRM lead conversion (idempotent).
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS linked_property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL;