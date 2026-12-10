-- Finance read for property co-managers: admin share level only (not view/edit).
-- Owners/brokers/managers unchanged; no automatic finance for all view partners.

CREATE OR REPLACE FUNCTION public.has_property_share(p_property_id uuid, p_min_level text DEFAULT 'view')
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM property_shares ps
    WHERE ps.property_id = p_property_id
      AND ps.shared_with = auth.uid()
      AND (ps.expires_at IS NULL OR ps.expires_at > now())
      AND (
        p_min_level = 'view'
        OR (p_min_level = 'edit' AND ps.permission_level IN ('edit', 'admin'))
        OR (p_min_level = 'admin' AND ps.permission_level = 'admin')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_property_finance(p_property_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM properties p
    WHERE p.id = p_property_id
      AND (
        p.broker_id = auth.uid()
        OR p.owner_id = auth.uid()
        OR public.is_admin()
        OR public.has_property_share(p.id, 'admin')
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_read_property_finance(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_read_property_finance(uuid) TO authenticated;

-- Supplement manager-scoped policies (OR via RLS permissive).
CREATE POLICY finance_share_admin_read_charges ON billing_charges
  FOR SELECT TO authenticated
  USING (property_id IS NOT NULL AND public.can_read_property_finance(property_id));

CREATE POLICY finance_share_admin_read_meters ON property_meters
  FOR SELECT TO authenticated
  USING (public.can_read_property_finance(property_id));

CREATE POLICY finance_share_admin_read_meter_readings ON meter_readings
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM property_meters m
      WHERE m.id = meter_readings.meter_id
        AND public.can_read_property_finance(m.property_id)
    )
  );

CREATE POLICY finance_share_admin_read_receipts ON payment_receipts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM leases l
      WHERE (
        (payment_receipts.lease_id IS NOT NULL AND l.id = payment_receipts.lease_id)
        OR (payment_receipts.tenant_id IS NOT NULL AND l.tenant_id = payment_receipts.tenant_id)
      )
        AND l.property_id IS NOT NULL
        AND public.can_read_property_finance(l.property_id)
    )
  );