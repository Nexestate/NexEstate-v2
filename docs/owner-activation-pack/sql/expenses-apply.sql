-- EXPENSES APPLY — operating_expenses
-- Target: ynpdtbgmbunntckqmcaf only.
-- Does not enable finance ledger writes. Does not invent demo amounts.
-- History is kept: no DELETE grant. Cancellation is a status change.

BEGIN;

CREATE TABLE IF NOT EXISTS public.operating_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES public.profiles(id),
  property_id uuid NOT NULL REFERENCES public.properties(id),
  unit_id uuid REFERENCES public.property_units(id),
  vendor_id uuid REFERENCES public.vendors(id),
  service_request_id uuid REFERENCES public.service_requests(id),
  category text NOT NULL,
  description text,
  amount numeric NOT NULL CHECK (amount >= 0),
  vat_amount numeric CHECK (vat_amount IS NULL OR vat_amount >= 0),
  currency text NOT NULL DEFAULT 'ILS',
  expense_date date NOT NULL,
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'partial', 'cancelled')),
  document_path text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS operating_expenses_manager_idx ON public.operating_expenses (manager_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS operating_expenses_property_idx ON public.operating_expenses (property_id, expense_date DESC);

-- One expense per stored invoice, including cancelled records. Legacy free-text references remain allowed.
CREATE UNIQUE INDEX IF NOT EXISTS operating_expenses_invoice_source_uidx
  ON public.operating_expenses (document_path)
  WHERE document_path LIKE '%/invoices/%/original.%';

ALTER TABLE public.operating_expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS operating_expenses_unit_scope ON public.operating_expenses;
CREATE POLICY operating_expenses_unit_scope ON public.operating_expenses AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (
    (unit_id IS NULL OR EXISTS (
      SELECT 1 FROM public.property_units u
      WHERE u.id = operating_expenses.unit_id AND u.property_id = operating_expenses.property_id
    ))
    AND (document_path IS NULL OR document_path NOT LIKE '%/invoices/%/original.%'
      OR split_part(document_path,'/',1) = (SELECT auth.uid())::text)
  );

DROP POLICY IF EXISTS operating_expenses_select_own ON public.operating_expenses;
CREATE POLICY operating_expenses_select_own ON public.operating_expenses
  FOR SELECT TO authenticated
  USING (public.can_read_property_ops(property_id) OR public.is_admin());

DROP POLICY IF EXISTS operating_expenses_insert_own ON public.operating_expenses;
CREATE POLICY operating_expenses_insert_own ON public.operating_expenses
  FOR INSERT TO authenticated
  WITH CHECK (
    manager_id = (SELECT auth.uid())
    AND (public.can_edit_property_ops(property_id) OR public.is_admin())
  );

DROP POLICY IF EXISTS operating_expenses_update_own ON public.operating_expenses;
CREATE POLICY operating_expenses_update_own ON public.operating_expenses
  FOR UPDATE TO authenticated
  USING (payment_status <> 'cancelled' AND (public.can_edit_property_ops(property_id) OR public.is_admin()))
  WITH CHECK (public.can_edit_property_ops(property_id) OR public.is_admin());

DROP POLICY IF EXISTS operating_expenses_delete_own ON public.operating_expenses;

REVOKE ALL ON TABLE public.operating_expenses FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.operating_expenses TO authenticated;
REVOKE DELETE, TRUNCATE ON TABLE public.operating_expenses FROM authenticated, anon, PUBLIC;

COMMIT;
