-- Align clients demand columns with CRM matching (idempotent; may already exist on prod).
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS min_rooms INT;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS min_area NUMERIC(10, 2);