-- DRAFT — extend property_kind for mixed_use, warehouse, other (additive ENUM values).
-- Apply after owner backup; existing rows unchanged.

ALTER TYPE property_kind ADD VALUE IF NOT EXISTS 'mixed_use';
ALTER TYPE property_kind ADD VALUE IF NOT EXISTS 'warehouse';
ALTER TYPE property_kind ADD VALUE IF NOT EXISTS 'other';