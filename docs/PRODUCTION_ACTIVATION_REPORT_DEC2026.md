# דוח הפעלת Production — NexEstate (2026-12-09)

**Supabase:** `ynpdtbgmbunntckqmcaf` · **GitHub:** `Nexestate/NexEstate-v2`

## 1. מיגרציות בפרוד (הוחלו — לא להריץ שוב)

| Version | תוכן |
|---------|------|
| `20261010120000` | support + import batches |
| `20261017130000` | tenant documents bucket + metadata (#37) |
| `61205160000` | notify-share delivery guard (#35) |
| `20261207120000` | marketing listings (**SQL**; שם בהיסטוריה תוקן ל-`marketing_listings`) |
| `20261207120500` | lease renewal RPC prep |
| `20261208120000` | marketing RLS (`shared_with`) (#28) |
| `20261208150000` | profiles role guard (#34) |
| `20261208160000` | signing public RPC (#36) |
| `20261209130000` | public properties featured RLS (#49) |
| `20261209160000`–`09233300` | finance + `renew_lease_with_finance_atomic` (#52/#21) |
| `20261209170000`–`09190000` | marketing leads + messaging (#28/#50) |

פרטים: `docs/PRODUCTION_DEPLOY_LOG_DEC2026.md`, `docs/MIGRATION_HISTORY_RECONCILIATION_DEC2026.md`

## 2. סנכרון GitHub

- **PR [#52](https://github.com/Nexestate/NexEstate-v2/pull/52)** — **MERGED** 2026-12-09
- **Merge commit:** `44b3609`
- **Head לפני merge:** `81a4ce0` (build fix)

## 3. Edge Functions (פרוד)

| Function | סטטוס |
|----------|--------|
| `notify-share` | v3+ |
| `send-tenant-messages` | deployed |
| `complete-signing` | v1 |
| `generate-agreement-pdf` | v1 |

## 4. Storage buckets (פרוד)

`avatars` (public), `documents`, `agreements-pdf`, `marketing-listing-images`, `tenant-documents` — **private**.

גיבוי אובייקטים: לא ב-SQL — ראה `storage-note.txt` בגיבוי; השלמה ידנית מ-Dashboard לפי צורך.

## 5. גיבויים

| תיקייה | Checksums |
|--------|-----------|
| `...\2026-12-09T14-58-47` | `checksum-manifest.json` |
| `...\2026-12-09T15-03-49` | idem |

`node scripts/verify-backup-deep.mjs` — schema/data OK.

## 6. Production smoke

`node scripts/production-smoke.mjs` — **כל הבדיקות PASS** (2026-12-09 PM).

## 7. Vercel

**חסום:** CLI מציג רק team `adwrks`; `nexestate_v2` לא מקושר.  
הוראות: `docs/VERCEL_NEXESTATE_LINK_DEC2026.md`

## 8. Feature flags / מודולים חיים

**לא הופעלו בפרוד** (אין deploy Frontend מאומת). אחרי merge + Vercel: `docs/FEATURE_FLAGS_ROLLOUT_DEC2026.md`.

## 9. Master Task

נמשך על הענף — CRM/workspaces/integrations mock (ללא סליקה).