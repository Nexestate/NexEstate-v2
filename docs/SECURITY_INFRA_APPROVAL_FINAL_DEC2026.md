# חבילות אישור פריסה סופיות — אבטחה (#34, #35, #36)

**תאריך:** 2026-12-09 · **Production ref:** `ynpdtbgmbunntckqmcaf` (קריאה בלבד)  
**`main`:** `0fa5d05` · **Production DEPLOYED (GitHub):** `0fa5d05` · smoke `/login` 200  
**סטטוס כולל:** **READY FOR PRODUCTION APPROVAL** (פרטנית לכל PR) — **לא לפרוס ללא אישור בעלים**

---

## בדיקות שלא סומנו כ-PASS מקומי מלא

| נושא | מצב | אימות מבוקר אחרי פריסה |
|------|-----|-------------------------|
| **Google OAuth** | לא E2E מקומי | login/register + invite בפרוד, חלון תחזוקה |
| **Kong Gateway JWT** | לא מלא מקומית (`functions serve` מדלג Kong) | POST `/functions/v1/notify-share` ללא `Authorization` → **401** מ-Kong |

---

## PR #34 — Role Guard

| שדה | ערך |
|-----|-----|
| **SHA סופי** | `3b00fb7ca43738125f9a77e622a0ba366e8ab9ec` (`security/pr7-profile-role-guard-ready`) |
| **מיגרציה** | `supabase/migrations/20261208150000_profiles_role_guard.sql` |
| **Edge** | אין |
| **תלות** | מומלץ ראשון בשלושתן; לא חוסם #35/#36 |
| **Production (MCP)** | `claim_pending_invites` + `on_profile_claim_invites` — **יש**; `profiles_prevent_role_self_escalation`, `handle_new_user` allowlist, `admin_assign_user_role` — **אין** |
| **בדיקות מקומיות** | `local-stack-integration.mjs` **15/15 PASS**; extended `pr34_claim_pending_invites` **PASS** |
| **לא בוצע** | Google OAuth E2E |
| **גיבוי** | PITR / snapshot לפני migration |
| **סדר פריסה** | 1) `supabase migration up` (קובץ יחיד) 2) smoke הרשמה email 3) smoke הזמנה 4) OAuth מבוקר |
| **Rollback בטוח** | תיקון קדימה; **אין** להסיר trigger ולאפשר self-admin |
| **תנאי עצירה** | הרשמה ל-admin; תפקיד לא ברשימה; שבירת invite claim |
| **אחרי פריסה** | broker/buyer signup; invite → share; OAuth רגרסיה |
| **סיכון** | OAuth — **בינוני** |

**מוכן לאישור:** ✅

---

## PR #35 — Notify Share

| שדה | ערך |
|-----|-----|
| **SHA סופי** | `7b79d5b9d4c1e7926c7e62e361c919801cc31231` (`security/pr3-notify-share-ready`) |
| **מיגרציה** | `supabase/migrations/20261205160000_notify_share_delivery_guard.sql` |
| **Edge** | `supabase/functions/notify-share/**` (+ `_shared`) |
| **תלות** | אחרי #34 מומלץ; migration לפני Edge |
| **Production** | Edge legacy; אין delivery guard ב-DB |
| **בדיקות מקומיות** | JWT matrix **6/6 PASS**; idempotency integration **PASS**; **`run-notify-share-disabled-harness.mjs` → 503 PASS, deliveryLogged=false** |
| **Gateway JWT** | **לא PASS מקומי** — ראו טבלה למעלה |
| **גיבוי** | שמירת revision Edge קודם; snapshot DB אם migration |
| **סדר פריסה** | 1) migration `20261205160000_...` 2) `supabase functions deploy notify-share` 3) smoke JWT 4) DISABLED flag smoke בפרוד (אופציונלי) |
| **Rollback** | `NOTIFY_SHARE_DISABLED=true` + deploy; **לא** deploy legacy ללא guards |
| **תנאי עצירה** | מייל ללא JWT; 503 לא עובד כש-disabled |
| **אחרי פריסה** | no-auth → 401; broker authorized → 200/202; duplicate idempotency |
| **סיכון** | Resend — **נמוך** אם אימות עם mailbox בדיקה |

**מוכן לאישור:** ✅ (בכפוף לאימות Kong + OAuth בפרוד)

---

## PR #36 — Signing Security

| שדה | ערך |
|-----|-----|
| **SHA סופי** | `9c4e2ceb6ca9961ceb0eca1273ecca2ee7dd1e3b` (`security/pr5-signing-public-rpc-ready`) |
| **מיגרציה** | `supabase/migrations/20261208160000_rpc_signing_public_minimal.sql` |
| **Edge** | אין שינוי חובה (לוודא `get-signing-link` לא מחליף RPC) |
| **תלות** | תיאום PR #5 — **אין** שני public RPC; revoke גישת anon ל-RPC ישן |
| **Production** | `get_signing_link_public_by_token` — **אין** |
| **בדיקות מקומיות** | public RPC minimal; expired **PASS**; completed replay **PASS**; hidden PII **PASS** |
| **גיבוי** | snapshot |
| **סדר פריסה** | migration יחידה → smoke token |
| **Rollback** | REVOKE EXECUTE ל-anon; **לא** להחזיר RPC מלא |
| **תנאי עצירה** | PII ב-JSON ציבורי; replay על completed |
| **אחרי פריסה** | valid / expired / signed tokens |
| **סיכון** | fallback client ישן — **בינוני** |

**מוכן לאישור:** ✅

---

## סדר פריסה מומלץ (שלושתן)

1. **#34** DB  
2. **#35** DB + Edge  
3. **#36** DB  

**#37** כספת מסמכים — חבילה נפרדת (ענף `infra/pr6-tenant-documents-migration-ready`).
