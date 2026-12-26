# חבילה מאוחדת — הוצאות תפעול ואחסון חשבוניות

יעד בלבד: `ynpdtbgmbunntckqmcaf`. אישור נפרד. עצמאי מ-persist. טרנזקציה אחת עם Rollback אוטומטי. אין מחיקת אובייקטי Storage.

העתיקו את הבלוק במלואו ל-SQL Editor. אין עריכה ידנית. אין להחיל מהסוכן.

```sql
-- UNIFIED EXPENSES + INVOICE STORAGE APPLY+VERIFY+RECORD
-- Target: ynpdtbgmbunntckqmcaf only. Production URL: https://www.nexestate.co
-- Separate owner approval. Independent of lease persist.
-- One transaction: preflight, operating_expenses, private invoice bucket, verify, record.
-- Any failure rolls the whole transaction back.
-- Does not enable VITE_ENABLE_FINANCE_LEDGER. Does not delete Storage objects.
-- Does not send documents to an external AI provider.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.operating_expenses') IS NOT NULL THEN
    RAISE EXCEPTION 'expenses-invoice preflight failed: operating_expenses already exists';
  END IF;
  IF exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports') THEN
    RAISE EXCEPTION 'expenses-invoice preflight failed: invoice bucket already exists';
  END IF;
  IF to_regclass('public.vendors') IS NULL OR to_regclass('public.service_requests') IS NULL THEN
    RAISE EXCEPTION 'expenses-invoice preflight failed: vendors or service_requests missing';
  END IF;
  IF NOT exists(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'can_edit_property_ops')
     OR NOT exists(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'can_read_property_ops') THEN
    RAISE EXCEPTION 'expenses-invoice preflight failed: property ops helpers missing';
  END IF;
  IF NOT exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-lease-imports') THEN
    RAISE EXCEPTION 'expenses-invoice preflight failed: ai-lease-imports bucket missing';
  END IF;
  IF exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224140000')
     OR exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224150000') THEN
    RAISE EXCEPTION 'expenses-invoice preflight failed: already recorded';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'expenses-invoice preflight failed: business counts changed';
  END IF;
END;
$$;

-- EXPENSES APPLY — operating_expenses
-- Target: ynpdtbgmbunntckqmcaf only.
-- Does not enable finance ledger writes. Does not invent demo amounts.
-- History is kept: no DELETE grant. Cancellation is a status change.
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



-- INVOICE STORAGE APPLY
-- Target: ynpdtbgmbunntckqmcaf only.
-- Private invoice drafts. Owner folder = auth.uid(). No public read.
-- Does not send files to an external AI provider. Does not delete existing Storage objects.
INSERT INTO storage.buckets (id, name, public)
VALUES ('ai-invoice-imports', 'ai-invoice-imports', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS ai_invoice_imports_select_own ON storage.objects;
CREATE POLICY ai_invoice_imports_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_insert_own ON storage.objects;
CREATE POLICY ai_invoice_imports_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_update_own ON storage.objects;
CREATE POLICY ai_invoice_imports_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'ai-invoice-imports' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS ai_invoice_imports_delete_own ON storage.objects;



DO $$
BEGIN
  IF to_regclass('public.operating_expenses') IS NULL THEN
    RAISE EXCEPTION 'expenses-invoice verify failed: table missing';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.operating_expenses'::regclass) THEN
    RAISE EXCEPTION 'expenses-invoice verify failed: rls disabled';
  END IF;
  IF has_table_privilege('authenticated', 'public.operating_expenses', 'DELETE')
     OR has_table_privilege('anon', 'public.operating_expenses', 'SELECT') THEN
    RAISE EXCEPTION 'expenses-invoice verify failed: grants';
  END IF;
  IF to_regclass('public.operating_expenses_invoice_source_uidx') IS NULL OR NOT EXISTS (
    SELECT FROM pg_policy WHERE polrelid='public.operating_expenses'::regclass
      AND polname='operating_expenses_unit_scope' AND NOT polpermissive
  ) THEN RAISE EXCEPTION 'expenses-invoice verify failed: source uniqueness or unit scope'; END IF;
  IF (SELECT count(*) FROM public.operating_expenses) <> 0 THEN
    RAISE EXCEPTION 'expenses-invoice verify failed: expense rows were written';
  END IF;
  IF NOT exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports' AND public = false) THEN
    RAISE EXCEPTION 'expenses-invoice verify failed: invoice bucket missing or public';
  END IF;
  IF NOT exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_select_own')
     OR NOT exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_insert_own')
     OR NOT exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_update_own')
     OR exists(SELECT 1 FROM pg_policy WHERE polname = 'ai_invoice_imports_delete_own') THEN
    RAISE EXCEPTION 'expenses-invoice verify failed: invoice policies';
  END IF;
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id = 'ai-invoice-imports') <> 0 THEN
    RAISE EXCEPTION 'expenses-invoice verify failed: invoice objects exist';
  END IF;
  IF (SELECT count(*) FROM public.leases) <> 29
     OR (SELECT count(*) FROM public.tenants) <> 31
     OR (SELECT count(*) FROM public.property_units) <> 30 THEN
    RAISE EXCEPTION 'expenses-invoice verify failed: business counts changed';
  END IF;
END;
$$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES
  ('20261224140000', 'operating_expenses_held_manual'),
  ('20261224150000', 'ai_invoice_imports_storage_held_manual')
ON CONFLICT (version) DO NOTHING;

COMMIT;

SELECT check_name, actual, expected, (actual = expected) AS ok
FROM (
  SELECT 'unified_expenses_invoice' AS check_name, 'passed' AS actual, 'passed' AS expected
  UNION ALL SELECT 'operating_expenses_exists', (to_regclass('public.operating_expenses') IS NOT NULL)::text, 'true'
  UNION ALL SELECT 'expense_rows', (SELECT count(*)::text FROM public.operating_expenses), '0'
  UNION ALL SELECT 'invoice_bucket_private', exists(SELECT 1 FROM storage.buckets WHERE id = 'ai-invoice-imports' AND public = false)::text, 'true'
  UNION ALL SELECT 'expenses_recorded', exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224140000')::text, 'true'
  UNION ALL SELECT 'invoice_recorded', exists(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261224150000')::text, 'true'
  UNION ALL SELECT 'leases', (SELECT count(*)::text FROM public.leases), '29'
  UNION ALL SELECT 'tenants', (SELECT count(*)::text FROM public.tenants), '31'
  UNION ALL SELECT 'units', (SELECT count(*)::text FROM public.property_units), '30'
) s
ORDER BY check_name;
```
