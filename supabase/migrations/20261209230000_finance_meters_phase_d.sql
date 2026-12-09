-- DRAFT ONLY — Finance Phase D meters (local). After finance_phase_b_core. Prod: ynpdtbgmbunntckqmcaf — approval required.

CREATE TYPE finance_meter_kind AS ENUM ('electricity', 'water', 'gas');

CREATE TYPE finance_meter_reading_status AS ENUM ('draft', 'confirmed', 'charged', 'void');

CREATE TABLE IF NOT EXISTS property_meters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES property_units(id) ON DELETE SET NULL,
  kind finance_meter_kind NOT NULL,
  meter_number text NOT NULL,
  label text,
  is_shared boolean NOT NULL DEFAULT false,
  allocation_notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (property_id, meter_number)
);

CREATE TABLE IF NOT EXISTS meter_readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  manager_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  meter_id uuid NOT NULL REFERENCES property_meters(id) ON DELETE CASCADE,
  previous_reading numeric(14, 3) NOT NULL CHECK (previous_reading >= 0),
  current_reading numeric(14, 3) NOT NULL CHECK (current_reading >= previous_reading),
  reading_date date NOT NULL,
  consumption numeric(14, 3) GENERATED ALWAYS AS (current_reading - previous_reading) STORED,
  tariff_per_unit numeric(12, 4),
  amount numeric(12, 2),
  photo_storage_path text,
  status finance_meter_reading_status NOT NULL DEFAULT 'draft',
  charge_id uuid REFERENCES billing_charges(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  UNIQUE (meter_id, reading_date, status) DEFERRABLE INITIALLY IMMEDIATE
);

CREATE INDEX IF NOT EXISTS meter_readings_meter_date_idx ON meter_readings(meter_id, reading_date DESC);

ALTER TABLE property_meters ENABLE ROW LEVEL SECURITY;
ALTER TABLE meter_readings ENABLE ROW LEVEL SECURITY;

CREATE POLICY meters_manager_rw ON property_meters
  FOR ALL TO authenticated USING (manager_id = auth.uid() OR public.is_admin())
  WITH CHECK (manager_id = auth.uid());

CREATE POLICY meter_readings_manager_rw ON meter_readings
  FOR ALL TO authenticated USING (manager_id = auth.uid() OR public.is_admin())
  WITH CHECK (manager_id = auth.uid());

DROP TRIGGER IF EXISTS finance_assert_refs ON property_meters;
CREATE TRIGGER finance_assert_refs BEFORE INSERT OR UPDATE ON property_meters
  FOR EACH ROW EXECUTE FUNCTION public.finance_assert_refs();

COMMENT ON TABLE property_meters IS 'Utility meters — consumption billing is manual confirm before charge (no auto double charge).';