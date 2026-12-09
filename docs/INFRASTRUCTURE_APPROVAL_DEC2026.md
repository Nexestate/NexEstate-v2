# אישור תשתיות — Dec 2026 (ללא Staging בענן)

**מדיניות:** `docs/NO_CLOUD_STAGING_POLICY.md` — אין פרויקט Supabase נוסף.

**Baseline `main`:** `ee73df3` (PR #39). **GitHub Deployment Production:** `ee73df3` (2026-12-09T06:39:06Z). Smoke: `/login` 200.

---

| PR | SHA ענף | סטטוס פיתוח | LOCAL TESTED | Prod schema (MCP read) | READY FOR PROD APPROVAL | DEPLOYED |
|----|---------|-------------|--------------|------------------------|-------------------------|----------|
| **#39** | `ee73df3` MERGED | MERGED | N/A (UI) | N/A | Frontend בטוח | **Production DEPLOYED** (GitHub env) |
| **#34** Role guard | `3b00fb7`+ | DEVELOPMENT COMPLETE | 15/15 + claim invites | `profiles` OK; **אין** `admin_assign_user_role` / role trigger PR7 | **כן** (migration+בדיקה מבוקרת) | לא |
| **#35** Notify | `security/pr3` | DEVELOPMENT COMPLETE | JWT 6/6 + idempotency; DISABLED=SKIP* | אין delivery guard בפרוד | **כן** (Edge אחרי DB) | לא |
| **#36** Signing | `9c4e2ce` | DEVELOPMENT COMPLETE | RPC/expiry/replay LOCAL | **אין** `get_signing_link_public_by_token` | **כן** (מיגרציה יחידה עם #5) | לא |
| **#37** Vault | `d608424`+ (v2 path) | DEVELOPMENT COMPLETE | partner/property paths PASS | bucket/RLS פרוד legacy | **כן** (migration+app path) | לא |
| **#21** Renewal | `prep/lease-renewal-ui-rpc` | IN PROGRESS | `renew_lease_atomic` PASS; UI+VAT RPC draft | אין RPC בפרוד | **לא** (Draft) | לא |
| **#28** Marketing | `prep/marketing-local-integration` | IN PROGRESS | DB publish/pause PASS | אין `marketing_listings` | **לא** (Draft) | לא |

\* `NOTIFY_SHARE_DISABLED`: הרץ `$env:NOTIFY_SHARE_DISABLED='true'; npx supabase functions serve notify-share` + PR #35 code → `scripts/test-notify-share-disabled.mjs` (503).

## סיכונים שנותרים (ללא Staging)

| נושא | סיכון | אימות מבוקר אחרי פריסה |
|------|--------|-------------------------|
| Google OAuth E2E | בינוני | login/register + invite בפרוד בחלון תחזוקה |
| Kong JWT Edge | נמוך–בינוני | smoke ללא Authorization → 401 |
| Resend | נמוך | staging flag / one test mailbox |

## סדר פריסה מוצע (כל PR בנפרד, אישור בעלים)

1. **#34** migration → smoke הרשמה → **#35** migration → Edge notify → **#36** RPC → **#37** migration+Storage (לא לשנות Auth prod).

**Rollback:** forward fix / Edge גרסה קודמת; **לא** להסיר guards כשגרה. DB: snapshot/PITR break-glass בלבד.