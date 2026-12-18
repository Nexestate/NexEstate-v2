# Migrations held from `supabase/migrations/`

Files here are **not** picked up by Supabase CLI. Move into `supabase/migrations/` only at the approved deploy wave.

| File | Wave |
|------|------|
| `20261017130000_tenant_document_files.sql` | **#37** document vault |
| `20261217180000_wp_d_notification_events_wave2.sql` | **WP-D** notification events · dedupe · audit · prefs · RLS |
| `20261217190000_ops_service_requests_vendors.sql` | **OPS** service_requests + vendors · tenant portal service calls |
| `20261217200000_finance_automation_prefs_held.sql` | **WP-FIN** finance automation JSON prefs (toggles only) |
| `20261217210000_ai_lease_imports_storage.sql` | **WP-AI-LEASE** private bucket `ai-lease-imports` · owner-only RLS |
| `20261218120000_tenant_account_link_held.sql` | **TENANT-LINK** `tenants.auth_user_id` + verified-email RPC + tenant self-read RLS · held until Production approval |
