-- Draft — הרחבת property_kind (לא בפרוד עד אישור)
-- Existing: apartment, house, office, commercial, industrial, land

ALTER TYPE property_kind ADD VALUE IF NOT EXISTS 'warehouse';
ALTER TYPE property_kind ADD VALUE IF NOT EXISTS 'mixed_use';
ALTER TYPE property_kind ADD VALUE IF NOT EXISTS 'other';