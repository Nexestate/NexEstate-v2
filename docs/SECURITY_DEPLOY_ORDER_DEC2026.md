# P0 Security & infra — סדר פריסה אחד (מעודכן)

**Target:** `ynpdtbgmbunntckqmcaf` בלבד. **לא** לפרוס #7 / #3 / #5 / #6 — הוחלפו.

## מיפוי ישן → מודרני

| ישן | מודרני | תוכן |
|-----|--------|------|
| PR **#7** role guard | **#34** `security/pr7-profile-role-guard-ready` | `20261208150000_profiles_role_guard.sql` |
| PR **#3** notify-share | **#35** `security/pr3-notify-share-ready` | Edge hardened + idempotency (לא לפרוס Edge legacy) |
| PR **#5** signing public RPC | **#36** `security/pr5-signing-public-rpc-ready` | `20261208160000_rpc_signing_public_minimal.sql` |
| PR **#6** tenant vault | **#37** `infra/pr6-tenant-documents-migration-ready` | `20261017130000_tenant_document_files.sql` |

טיוטות `supabase/draft/sql/20261205120000_*` — **לא** לפרוס אם #34 כבר כולל guard חזק יותר.

## סדר מומלץ (חומרה + תלות)

1. **#49** — `4c10ce1` — RLS שיווק / featured (P0 חשיפה ציבורית)
2. **#34** — Role guard (P0 escalation)
3. **#35** — notify-share Edge (+ DB בענף אם נדרש)
4. **#28** / **#50** — מוצר (אחרי #49 לשיווק)
5. **#36** — signing RPC מינימלי לציבור
6. **#51** — Edge PDF עברית (עצמאי מ-#36/#37)
7. **#37** — כספת מסמכים (+ פרונט)
8. **#21 + #52** — חידוש אטומי + finance (staging בלבד)

## READ-ONLY + GO/NO-GO

ראו **מדריך יחיד:** `docs/OWNER_RELEASE_RUNBOOK_DEC2026.md` (גיבוי, PITR, שאילתות, smoke, rollback).

## SHAs לאישור

| PR | Branch / SHA |
|----|----------------|
| #49 | `4c10ce1` |
| #34 | `3b00fb7` |
| #35 | `7b79d5b9` |
| #36 | `9c4e2ceb` |
| #37 | `befe5f4f`+ |
| #51 | `c802a8a` (קוד) |