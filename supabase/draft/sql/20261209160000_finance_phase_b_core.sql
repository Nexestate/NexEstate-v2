-- DRAFT ONLY — NexEstate Finance Phase B (local dev). Target prod: ynpdtbgmbunntckqmcaf — owner approval required.
-- Additive: keeps leases.monthly_rent and lease_payments; new ledger sits alongside.

CREATE TYPE finance_payment_method_kind AS ENUM (
  'bank_standing_order',
  'card_standing_order',
  'check',
  'bank_transfer',
  'cash',
  'bit',
  'paybox',
  'card',
  'other'
);

CREATE TYPE finance_charge_category AS ENUM (
  'rent',
  'management_fee',
  'waste',
  'municipal_tax',
  'electricity',
  'water',
  'gas',
  'maintenance',
  'parking',
  'cleaning',
  'security',
  'custom'
);

CREATE TYPE finance_charge_frequency AS ENUM (
  'one_time',
  'monthly',
  'quarterly',
  'yearly',
  'per_sqm',
  'consumption'
);

CREATE TYPE finance_charge_status AS ENUM (
  'draft',
  'open',
  'partially_paid',
  'paid',
  'void',
  'written_off'
);

CREATE TYPE finance_receipt_status AS ENUM (
  'recorded',
  'allocated',
  'void',
  'refunded'
);

CREATE TYPE finance_check_status AS ENUM (
  'received',
  'deposited',
  'cleared',
  'bounced',
  'cancelled'
);

CREATE TYPE finance_standing_order_status AS ENUM (
  'documented',
  'active_integration',
  'paused',
  'cancelled',
  'failed'
);

-- Catalog of charge types (defaults + per-manager custom)
CREATE TABLE IF NOT EXISTS charge_catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category finance_charge_category NOT NULL,
  label text NOT NULL,
  default_amount numeric(12, 2),
  default_frequency finance_charge_frequency NOT NULL DEFAULT 'monthly',
  vat_applicable boolean NOT NULL DEFAULT false,
  vat_rate numeric(5, 2),
  amount_basis text NOT NULL DEFAULT 'net' CHECK (amount_basis IN ('net', 'gross')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Payment instrument (metadata only — no PAN/CVV)
CREATE TABLE IF NOT EXISTS payment_instruments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  lease_id uuid REFERENCES leases(id) ON DELETE CASCADE,
  kind finance_payment_method_kind NOT NULL,
  label text,
  is_default boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  lease_id uuid REFERENCES leases(id) ON DELETE SET NULL,
  instrument_id uuid REFERENCES payment_instruments(id) ON DELETE SET NULL,
  check_number text NOT NULL,
  amount numeric(12, 2) NOT NULL,
  received_date date,
  due_date date NOT NULL,
  deposited_date date,
  cleared_date date,
  bank_name text,
  branch_code text,
  reference text,
  notes text,
  document_storage_path text,
  status finance_check_status NOT NULL DEFAULT 'received',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS standing_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  lease_id uuid REFERENCES leases(id) ON DELETE SET NULL,
  instrument_id uuid REFERENCES payment_instruments(id) ON DELETE SET NULL,
  kind finance_payment_method_kind NOT NULL CHECK (kind IN ('bank_standing_order', 'card_standing_order')),
  provider_slug text,
  integration_connection_id uuid,
  amount numeric(12, 2),
  frequency finance_charge_frequency NOT NULL DEFAULT 'monthly',
  billing_day smallint CHECK (billing_day BETWEEN 1 AND 28),
  start_date date,
  end_date date,
  status finance_standing_order_status NOT NULL DEFAULT 'documented',
  last_charge_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Bill for a period (charge ≠ receipt)
CREATE TABLE IF NOT EXISTS billing_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  property_id uuid REFERENCES properties(id) ON DELETE SET NULL,
  unit_id uuid REFERENCES property_units(id) ON DELETE SET NULL,
  tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  lease_id uuid REFERENCES leases(id) ON DELETE SET NULL,
  catalog_item_id uuid REFERENCES charge_catalog_items(id) ON DELETE SET NULL,
  category finance_charge_category NOT NULL,
  description text NOT NULL,
  amount numeric(12, 2) NOT NULL,
  currency text NOT NULL DEFAULT 'ILS',
  frequency finance_charge_frequency NOT NULL,
  due_date date NOT NULL,
  period_start date,
  period_end date,
  vat_applicable boolean NOT NULL DEFAULT false,
  vat_rate numeric(5, 2),
  amount_basis text NOT NULL DEFAULT 'net' CHECK (amount_basis IN ('net', 'gross')),
  payee_entity text,
  status finance_charge_status NOT NULL DEFAULT 'open',
  legacy_lease_payment_id uuid REFERENCES lease_payments(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  lease_id uuid REFERENCES leases(id) ON DELETE SET NULL,
  instrument_id uuid REFERENCES payment_instruments(id) ON DELETE SET NULL,
  method finance_payment_method_kind NOT NULL,
  amount numeric(12, 2) NOT NULL,
  currency text NOT NULL DEFAULT 'ILS',
  received_at timestamptz NOT NULL DEFAULT now(),
  reference text,
  notes text,
  status finance_receipt_status NOT NULL DEFAULT 'recorded',
  external_provider_slug text,
  external_transaction_id text,
  legacy_lease_payment_id uuid REFERENCES lease_payments(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (external_provider_slug, external_transaction_id)
);

CREATE TABLE IF NOT EXISTS payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL REFERENCES payment_receipts(id) ON DELETE CASCADE,
  charge_id uuid NOT NULL REFERENCES billing_charges(id) ON DELETE RESTRICT,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS financial_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS billing_charges_lease_due_idx ON billing_charges(lease_id, due_date);
CREATE INDEX IF NOT EXISTS payment_receipts_tenant_idx ON payment_receipts(tenant_id, received_at DESC);
CREATE INDEX IF NOT EXISTS payment_allocations_receipt_idx ON payment_allocations(receipt_id);

ALTER TABLE charge_catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_instruments ENABLE ROW LEVEL SECURITY;
ALTER TABLE checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE standing_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_audit_log ENABLE ROW LEVEL SECURITY;

-- RLS: manager scope (mirror lease_payments pattern)
CREATE POLICY finance_manager_rw ON billing_charges
  FOR ALL USING (manager_id = auth.uid())
  WITH CHECK (manager_id = auth.uid());

CREATE POLICY finance_manager_rw ON payment_receipts
  FOR ALL USING (manager_id = auth.uid())
  WITH CHECK (manager_id = auth.uid());

CREATE POLICY finance_manager_rw ON payment_allocations
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM payment_receipts r
      WHERE r.id = receipt_id AND r.manager_id = auth.uid()
    )
  );

CREATE POLICY finance_admin ON billing_charges FOR ALL USING (public.is_admin());
CREATE POLICY finance_admin ON payment_receipts FOR ALL USING (public.is_admin());

COMMENT ON TABLE billing_charges IS 'Posted charges — not cash until allocated receipt exists.';
COMMENT ON TABLE payment_receipts IS 'Actual collections; future-dated checks stay in checks table until cleared.';