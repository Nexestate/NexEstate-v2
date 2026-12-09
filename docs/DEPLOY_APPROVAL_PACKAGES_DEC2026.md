# חבילות אישור פריסה — #34, #35, #36, #37

**Production ref (read-only):** `ynpdtbgmbunntckqmcaf` · **לא לפרוס ללא אישור בעלים.**

---

## PR #34 — Role Guard

| | |
|--|--|
| **SHA** | `3b00fb7ca43738125f9a77e622a0ba366e8ab9ec` (`security/pr7-profile-role-guard-ready`) |
| **מיגרציה** | `supabase/migrations/20261208150000_profiles_role_guard.sql` |
| **תלות** | אין חובה ב-#35/#36; מומלץ לפני הרשמות חדשות בפרוד |
| **Production gap** | `profiles` + `on_profile_claim_invites` + `claim_pending_invites` — יש; trigger `profiles_prevent_role_self_escalation`, `handle_new_user` allowlist, `admin_assign_user_role` — **אין** |
| **בדיקות מקומיות** | `local-stack-integration.mjs` 15/15; extended `pr34_claim_pending_invites` PASS |
| **לא מקומי** | Google OAuth E2E |
| **גיבוי** | Snapshot/PITR לפני migration |
| **סדר** | 1) `supabase db push` migration בלבד 2) smoke הרשמה broker/buyer 3) smoke הזמנה |
| **עצירה** | self-admin אפשרי; הרשמה לתפקיד לא מורשה |
| **Rollback** | forward-fix trigger; **לא** להסיר trigger ולהחזיר escalation |
| **אחרי פריסה** | OAuth login + invite claim בחלון מבוקר; `admin_assign_user_role` smoke (service role בלבד) |
| **סיכון** | OAuth regression — בינוני |

---

## PR #35 — Notify Share

| | |
|--|--|
| **SHA** | `7b79d5b9d4c1e7926c7e62e361c919801cc31231` (`security/pr3-notify-share-ready`) |
| **מיגרציה** | (אם קיימת בענף — delivery/idempotency tables; בדוק ענף) |
| **Edge** | `supabase/functions/notify-share/**` |
| **תלות** | מומלץ אחרי #34 |
| **בדיקות מקומיות** | JWT matrix 6/6; **503 PASS** — `node scripts/run-notify-share-disabled-harness.mjs` (serve מבודד, env-file, teardown מבוקר; **exit code = תוצאת בדיקה בלבד**) |
| **Gateway JWT** | **לא PASS מקומי מלא** — `functions serve --no-verify-jwt` מדלג Kong. אימות פונקציה: 401 ללא Authorization. **אחרי פריסה מאושרת:** POST ללא JWT → 401 מ-Kong; `verify_jwt` ב-`config.toml` |
| **גיבוי** | Edge revision קודמת ב-Vercel/Supabase |
| **סדר** | 1) DB (אם יש) 2) `supabase functions deploy notify-share` |
| **עצירה** | 503 לא עובד כש-disabled; מייל נשלח בלי JWT תקף |
| **Rollback** | deploy Edge קודם **רק** אם hardened; אחרת DISABLED=true + deploy |
| **אחרי פריסה** | POST ללא JWT → 401; DISABLED smoke; idempotency key כפול |
| **סיכון** | Resend — שלח רק ל-test mailbox באימות |

---

## PR #36 — Signing Public RPC

| | |
|--|--|
| **SHA** | `9c4e2ceb6ca9961ceb0eca1273ecca2ee7dd1e3b` (`security/pr5-signing-public-rpc-ready`) |
| **מיגרציה** | `supabase/migrations/20261208160000_rpc_signing_public_minimal.sql` |
| **תלות** | תיאום עם PR #5 — אין שני RPC פומביים סותרים; revoke SELECT ישן ל-anon |
| **Production gap** | `get_signing_link_public_by_token` **אין** |
| **בדיקות** | extended: expired, completed replay PASS |
| **גיבוי** | snapshot |
| **סדר** | migration יחידה |
| **Rollback** | REVOKE EXECUTE; לא להחזיר RPC מלא ל-anon |
| **אחרי פריסה** | token תקף/פג/חתום; אין שדות מנהל ב-JSON |
| **סיכון** | fallback בקליינט ישן — בדוק `get-signing-link` Edge |

---

## PR #37 — Tenant Documents Vault

| | |
|--|--|
| **SHA** | `befe5f4f4fad4d90c9966e673232abfbdda9a9a3`+ (כולל property-scope; commit נוסף על הענף עם resolve מפורש) |
| **מיגרציה** | `supabase/migrations/20261017130000_tenant_document_files.sql` (v2 paths + RLS) |
| **Frontend** | `tenantDocumentsService.ts`, `TenantDocumentsPanel` — `propertyId` מפורש; פריסה **יחד** עם migration |
| **תלות** | אין #34–#36; אחרי buckets בפרוד |
| **בדיקות** | storage extended PASS; `local-pr37-storage-edge-cases.mjs` PASS; `local-tenant-documents-full-flow.mjs` PASS |
| **E2E UI** | `e2e/documents-vault-demo.spec.ts` (demo); flow מקומי מלא בסקריפט Node |
| **גיבוי** | snapshot + רשימת paths v1 קיימים |
| **סדר** | migration → deploy frontend → smoke upload partner deny |
| **Rollback** | השבתת policies חדשות; שמירת v1 read לבעלים |
| **תאימות לאחור** | paths v1 — partner ללא גישה; manager/broker כן |