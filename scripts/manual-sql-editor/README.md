# Manual SQL Editor apply pack (NexEstate production)

**Target only:** Supabase project `ynpdtbgmbunntckqmcaf` (`https://ynpdtbgmbunntckqmcaf.supabase.co`).

Run scripts in the Supabase Dashboard **SQL Editor** as the owner account. Preferred path: `unified-stage2-3-3b-apply-verify-record.sql` as one copy-paste. The older one-stage files remain available.

| Stage | Purpose | Apply file | Rollback file | Unrecord |
|-------|---------|------------|---------------|----------|
| 1 | Storage policy helper | `stage1-storage-apply.sql` | `stage1-storage-rollback.sql` | `unrecord-stage1-migration.sql` |
| 2 | Append-only `lease_rental_history` | `stage2-history-apply.sql` | `stage2-history-rollback.sql` | `unrecord-stage2-migration.sql` |
| 3 | Atomic persist RPCs | `stage3-atomic-rpc-apply.sql` | `stage3-atomic-rpc-rollback.sql` | `unrecord-stage3-migration.sql` |

Every Apply/Rollback/Record/Unrecord script uses `BEGIN;` … `COMMIT;` for atomic execution in SQL Editor.

For each stage:

1. Run the matching `*-preflight.sql` (read-only).
2. Run the `*-apply.sql`.
3. Run the matching `*-verify.sql` (read-only).
4. Run `record-migration-version.sql` for that stage only after verify passes.
5. Update `docs/MANUAL_SQL_EDITOR_APPLY_PACK_HE.md` log section with timestamp and operator.

**Do not** apply `20261219120000_storage_profile_select_held.sql`. **Do not** enable `VITE_ENABLE_AI_LEASE_PERSIST` until stage 3 is verified and you approve business writes separately.

Full Hebrew guide: `docs/MANUAL_SQL_EDITOR_APPLY_PACK_HE.md`.