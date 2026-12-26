-- DEPRECATED for production 2026-12-26. Use signing-edge-service-grants-apply.sql instead.
-- That pack grants signing_links + minimal columns on properties and profiles.
-- Rollback for the old links-only grant: signing-edge-access-rollback.sql
-- Rollback for full pack: signing-edge-service-grants-rollback.sql
DO $stop$
BEGIN
  RAISE EXCEPTION 'Use signing-edge-service-grants-apply.sql (not this file). See SIGNING_EDGE_SERVICE_ROLE_HE.md';
END $stop$;