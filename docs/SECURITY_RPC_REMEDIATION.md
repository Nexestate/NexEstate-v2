# תוכנית תיקון — Security Definer & RLS (ללא REVOKE גורף)

**יעד:** צמצום חשיפת API תוך שמירה על RLS policies שקוראות לפונקציות עזר (`is_admin()`, `owns_property()`, וכו').

## עקרונות

1. **פונקציות עזר פנימיות** — בשימוש רק בביטויי RLS: להשאיר `SECURITY DEFINER` + `search_path = public`; לשקול `REVOKE EXECUTE` מ-`PUBLIC`/`anon`/`authenticated` **רק** אחרי וידוא שאין קריאות RPC מהפרונט (בדיקה ב-`src/`).
2. **פונקציות API מכוונות** — חתימה, לידים, invites: גישה מבוקרת; להעדיף views מצומצמים או Edge עם אימות.
3. כל שינוי הרשאות — סביבה מבודדת (local stack / branch DB) לפני פרוד.

## מיפוי לפי קבוצה

### A. עזר RLS (לא לקריאה ישירה מ-REST)

`is_admin`, `is_admin_or_superadmin`, `is_broker_staff`, `owns_property`, `has_property_share`, `can_read_property`, `can_view_property`, `can_manage_property`, `current_user_role`

| פעולה | סיכון אם נשאר ל-anon |
|--------|----------------------|
| `REVOKE EXECUTE ON ... FROM PUBLIC` + GRANT ל-`postgres`, `service_role` | ביטויי policy ממשיכים לעבוד; REST לא יקרא RPC |

**תלות:** כל מדיניות RLS שמזכירה `public.is_admin()` — **לא** להסיר את הפונקציה.

**בדיקה:** `grep -r "\.rpc\('is_admin'" src/` — אין.

### B. הרשמה ופרופיל

| פונקציה | המלצה |
|---------|--------|
| `handle_new_user` | טריגר בלבד — `REVOKE` מ-REST; תיקון role מ-metadata (ראה PR-D) |
| `claim_pending_invites` | טריגר על `profiles` — `REVOKE` מ-REST |
| `claim_my_pending_invites` | RPC לאחר login — **authenticated בלבד**, `REVOKE` מ-anon |

### C. חתימה ציבורית

| פונקציה | מצב נוכחי | תיקון מוצע (PR-E) |
|---------|-----------|------------------|
| `get_signing_link_by_token` | מחזיר שורה מלאה | פונקציה חדשה `get_signing_link_public_by_token` — עמודות מינימליות; שמירה על token + תוקף |
| `complete_signing_by_token` | עדכון לפי token | להוסיף מעבר סטטוס חד-כיווני; אופציונלי rate limit ב-Edge |

**זרימה ציבורית:** להשאיר `anon`+`authenticated` על **פונקציות הציבור** בלבד, לא על עזר.

### D. לידים / דפי נחיתה

`get_landing_page_by_slug`, `create_public_lead` — מכוון ל-anon; captcha/rate limit בשלב עתידי.

### E. יצירת קישורי חתימה

`create_broker_signing_link` — להוסיף בדיקת `broker_id = auth.uid()` + בעלות/ניהול על `property_id` כשמוגדר (מיגרציה PR-E).

### F. `set_updated_at`

הוספת `SET search_path = public` (P3).

## סדר PR מומלץ

1. PR-D — profiles / `handle_new_user`
2. PR-E — signing RPC + grants ממוקדים
3. PR נפרד — REVOKE עזר RLS מ-REST (אחרי staging)

## Rollback

כל מיגרציה עם `DROP FUNCTION` / `CREATE OR REPLACE` — לשמור עותק `pg_get_functiondef` לפני פריסה (כמו ב-baseline עתידי).