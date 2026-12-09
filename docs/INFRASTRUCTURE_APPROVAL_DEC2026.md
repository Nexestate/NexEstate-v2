# דוח אישור תשתיות — Dec 2026

**מדיניות:** אין Staging בענן (`docs/NO_CLOUD_STAGING_POLICY.md`). Supabase Production **קריאה בלבד** דרך MCP (`ynpdtbgmbunntckqmcaf`).

**Baseline `main`:** `ee73df3` (PR #39 merged). **GitHub Deployment `Production`:** `ee73df36d3447a5b5c2ba03c085d23870692ab00` · 2026-12-09T06:39:06Z. Smoke: `https://www.nexestate.co/login` → 200.

**Vitest:** 92 PASS · **Playwright:** 144 PASS (על `main` @ `ee73df3`).

---

## טבלת PRים לאישור פריסה (#34–#37, #21, #28)

### PR #34 — Role Guard (`security/pr7-profile-role-guard-ready`)

| שדה | ערך |
|-----|-----|
| **Commit SHA (ענף)** | `3b00fb7`+ (בדוק `origin/security/pr7-profile-role-guard-ready`) |
| **מצב** | DEVELOPMENT COMPLETE · **LOCAL TESTED** · לא MERGED |
| **מה הושלם** | הרשמה לתפקידים מותרים, חסימת self-admin, `admin_assign_user_role`, הזמנות/`claim_pending_invites`, הפרדת נתונים |
| **בדיקות מקומיות** | `scripts/local-stack-integration.mjs` (15/15) + extended claim invites PASS |
| **לא נבדק מקומית** | Google OAuth E2E מלא |
| **Production (MCP)** | `profiles` + trigger `on_profile_claim_invites` + `claim_pending_invites` — **יש**. `admin_assign_user_role` / מיגרציית PR7 — **אין** |
| **סיכון שנותר** | OAuth regression בפרוד — בינוני |
| **סדר פריסה** | 1) DB migration בלבד → 2) smoke הרשמה/הזמנה מבוקר |
| **גיבוי** | PITR / snapshot לפני migration |
| **Rollback בטוח** | תיקון קדימה; **לא** להסיר guards או לאפשר self-admin כשגרה |
| **תנאי עצירה** | כשל smoke הרשמה / הזמנה / role escalation |
| **מוכן לאישור פריסה?** | **READY FOR PRODUCTION APPROVAL** (מיגרציה + תוכנית OAuth מבוקרת) |

---

### PR #35 — Notify Share (`security/pr3-notify-share-ready`)

| שדה | ערך |
|-----|-----|
| **Commit SHA** | `origin/security/pr3-notify-share-ready` (HEAD עדכני בענף) |
| **מצב** | DEVELOPMENT COMPLETE · **LOCAL TESTED** (חלקי) · לא MERGED |
| **מה הושלם** | JWT בפונקציה, idempotency, `NOTIFY_SHARE_DISABLED` בקוד, delivery guard |
| **בדיקות מקומיות** | `notify-share-jwt-matrix.mjs` 6/6; idempotency ב-integration |
| **לא נבדק מקומית** | **503 עם DISABLED** — חסום: runtime edge קיים + קוד legacy על disk אחרי serve; Kong gateway JWT **לא PASS** (serve מדלג Kong) |
| **Production** | Edge legacy ללא guards PR #35 |
| **סיכון** | שליחת מייל לא מורשית עד פריסה — גבוה בפרוד; נמוך אחרי פריסה |
| **סדר פריסה** | 1) DB migration (אם יש) → 2) Edge `notify-share` |
| **Rollback** | redeploy Edge קודם **רק** אם קודם כבר harden; אחרת forward-fix |
| **תנאי עצירה** | 503 לא עובד בפרוד כש-disabled; 401 לא מ-Kong אחרי enable JWT |
| **מוכן לאישור?** | **READY FOR PRODUCTION APPROVAL** לאחר הרצה מקומית של `scripts/test-notify-share-disabled.mjs` עם PR #35 בלבד (ראה למטה) |
| **אימות DISABLED** | עצור edge runtime כפול → checkout PR #35 `supabase/functions/notify-share` → `$env:NOTIFY_SHARE_DISABLED='true'; npx supabase functions serve notify-share` → `node scripts/test-notify-share-disabled.mjs` (מצפה 503, ללא מייל) |

---

### PR #36 — Signing Security (`security/pr5-signing-public-rpc-ready`)

| שדה | ערך |
|-----|-----|
| **Commit SHA** | `9c4e2ce`+ |
| **מצב** | DEVELOPMENT COMPLETE · **LOCAL TESTED** · לא MERGED |
| **מה הושלם** | `get_signing_link_public_by_token` מינימלי, חסימת RPC ישן ל-anon, expiry/replay, הסתרת PII |
| **בדיקות מקומיות** | extended: expired, completed replay PASS |
| **Production** | רק `claim_pending_invites` — **אין** public signing RPC |
| **סיכון** | חשיפת נתוני חתימה בפרוד — גבוה עד פריסה |
| **סדר פריסה** | מיגרציה אחת (תיאום עם PR #5 ללא כפילות) |
| **Rollback** | revoke EXECUTE ל-anon; לא להחזיר RPC ישן פגיע |
| **מוכן לאישור?** | **READY FOR PRODUCTION APPROVAL** |

---

### PR #37 — כספת מסמכים (`infra/pr6-tenant-documents-migration-ready`)

| שדה | ערך |
|-----|-----|
| **Commit SHA** | **`7692828`** (v2 paths + partner RLS) |
| **מצב** | DEVELOPMENT COMPLETE · **LOCAL TESTED** · לא MERGED ל-main |
| **מה הושלם** | bucket `tenant-documents`, `document_files`, RLS, נתיב Storage v2 `{manager}/{property}/{tenant}/...`, תיקון partner רק לנכס משותף, `tenantDocumentsService` + UI קיים (`TenantDocumentsPanel`, `DocumentsVaultPage`) |
| **בדיקות מקומיות** | extended partner matrix PASS; `local-pr37-storage-edge-cases.mjs` (multi-property tenant, hist P2, partner deny) PASS |
| **לא נבדק מקומית** | תפוגת signed URL בזמן אמת; Playwright מלא לכספת |
| **Production** | סכימת vault/RLS ישנה ללא v2 paths |
| **סיכון** | גישת partner cross-property עד פריסה — מתוקן בענף |
| **סדר פריסה** | 1) migration + policies → 2) deploy frontend עם paths v2 (יחד באותו חלון) |
| **Rollback** | השבתת bucket policies חדשות; **לא** לפתוח public read |
| **מוכן לאישור פריסת תשתית?** | **READY FOR PRODUCTION APPROVAL** (מיגרציה + אפליקציה ביחד) |

---

### PR #21 — חידוש חוזים (Draft)

| שדה | ערך |
|-----|-----|
| **Commit SHA** | `prep/lease-renewal-ui-rpc` (RPC wiring) + draft SQL `20261207120000_lease_renewal_rpc_prep.sql` (VAT atomic) |
| **מצב** | **IN PROGRESS** · LOCAL TESTED חלקי · **Draft** |
| **מה הושלם** | `renew_lease_atomic` + `p_include_vat`/`p_vat_rate` ב-draft SQL; UI קיים עם `createRenewalLease` |
| **בדיקות מקומיות** | extended **SKIP** (overload כפול של `renew_lease_atomic` במסד מקומי — לנקות לפני הרצה) |
| **חסר** | E2E UI→DB, concurrent renewals, `activate_due_scheduled_leases`, הסרת עדכון VAT נפרד אחרי RPC |
| **Production** | אין `renew_lease_atomic` |
| **מוכן לאישור?** | **BLOCKED** (Draft — לא READY) |

---

### PR #28 — שיווק יחידות (Draft)

| שדה | ערך |
|-----|-----|
| **Commit SHA** | `prep/marketing-local-integration` |
| **מצב** | **IN PROGRESS** · LOCAL TESTED (DB) · **Draft** |
| **מה הושלם** | draft/publish/pause + buyer denied ב-`local-marketing-listings-integration.mjs` |
| **חסר** | UI מלא, Storage תמונות, לידים ציבוריים, חיפוש — ללא demo/localStorage |
| **Production** | אין `marketing_listings` |
| **מוכן לאישור?** | **BLOCKED** (Draft) |

---

## תוויות סטטוס (סיכום)

| PR | DEVELOPMENT | LOCAL TESTED | READY FOR PROD APPROVAL | MERGED | DEPLOYED |
|----|-------------|--------------|-------------------------|--------|----------|
| #39 | — | — | — | ✅ `ee73df3` | ✅ Production GitHub |
| #34 | ✅ | ✅ | ✅ | ❌ | ❌ |
| #35 | ✅ | ⚠️ (503 pending) | ⚠️ | ❌ | ❌ |
| #36 | ✅ | ✅ | ✅ | ❌ | ❌ |
| #37 | ✅ | ✅ | ✅ | ❌ | ❌ |
| #21 | 🔄 | חלקי | ❌ Draft | ❌ | ❌ |
| #28 | 🔄 | DB בלבד | ❌ Draft | ❌ | ❌ |