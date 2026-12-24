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
| `20261218140000_user_ui_preferences_held.sql` | **UI-PREFS** server user preferences · held |
| `20261218150000_ai_lease_import_jobs_held.sql` | **AI-LEASE-JOBS** import job tracking · held until backup + approval |
| `20261219120000_storage_profile_select_held.sql` | **STORAGE-GRANT** earlier draft; includes unused DML restore · do not apply blindly |
| `20261219130000_storage_policy_helper_held.sql` | **STORAGE-POLICY** SECURITY DEFINER helper only · no table DML restore · owner conditionally approved 23.12.2026 · not applied (no valid production write path) |
| `20261219130000_storage_policy_helper_rollback_held.sql` | **STORAGE-POLICY rollback** restores previous policy · drops helper · held |
| `20261223160000_lease_rental_history_held.sql` | **LEASE-HISTORY** append-only rental history · RLS · blocks UPDATE/DELETE/TRUNCATE · held until persist approval |
| `20261223160000_lease_rental_history_rollback_held.sql` | **LEASE-HISTORY rollback** drops history table only · held |
| `20261223170000_lease_import_atomic_rpc_held.sql` | **LEASE-PERSIST-RPC** per-operation persist/correct/activate/cancel · server snapshots · server gate starts OFF · contract fields in the same transaction |
| `20261223170000_lease_import_atomic_rpc_rollback_held.sql` | **LEASE-PERSIST-RPC rollback** drops functions and persist gate · does not undo saved rows |
| `20261224120000_lease_import_contract_fields_held.sql` | **LEASE-FIELDS** missing values never overwrite · approved present values may update existing columns · held |
| `20261224130000_future_lease_server_activation_held.sql` | **FUTURE-LEASE** superseded by Stage 3 RPC pack · do not apply separately |
| `20261224140000_operating_expenses_held.sql` | **FINANCE-EXPENSES** operating_expenses + property-ops RLS · no DELETE · held |
| `20261224140000_operating_expenses_rollback_held.sql` | **FINANCE-EXPENSES rollback** blocks DROP when rows exist · held |
| `20261224150000_ai_invoice_imports_storage_held.sql` | **INVOICE-STORAGE** private invoice drafts bucket · no delete policy · held |
| `20261219140000_tenant_auth_uid_only_held.sql` | **TENANT-LINK** auth.uid() + explicit `auth_user_id` · no email fallback · held |
| `20261229110000_wave_b_plus_production_rollback.sql` | rollback helper for Wave B+ |

Do not apply sensitive GRANT/RLS/RPC changes without owner approval. During development, take a point-in-time export of the affected records and policies. Full commercial backup and verified restore are required before external-customer launch, not before every development change.
