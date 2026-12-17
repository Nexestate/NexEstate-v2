# WP-ADMIN-PROP — טיוטת RLS / הרשאות שרת (לא להחיל בפרוד)

**סטטוס:** טיוטת תכנון בלבד · **אין** להריץ migration על `ynpdtbgmbunntckqmcaf` ללא אישור Production.

---

## עקרונות

1. **`public.is_admin()`** — צפייה תפעולית למטרות תמיכה, **לא** `UPDATE` גורף על נכסי לקוחות.
2. **ניהול עסקי** — רק `owns_property`, `property_shares` עם `edit`/`admin`, או RPC ייעודי.
3. **נתונים רגישים** (כרטסת, PII מלא, מסמכי שוכר) — דורשים grant מפורש + רישום audit.
4. **הפרדה:** צפיית אדמין ≠ זהות ברוקר על הנכס.

---

## מצב נוכחי (ממצאי migrations)

- טריגרים ו־guards על `properties` משתמשים ב־`is_admin()` לחריגים (פרסום, שינוי בעלות).
- מדיניות SELECT על `properties` / `leases` / `tenants` לרוב מבוססת בעלות ושיתוף — אדמין לעיתים רואה הכל דרך `is_admin()` (יש להצר בשלב הבא).

---

## הצעה: שכבות גישה

### A. צפיית פלטפורמה (Platform inspect)

טבלת עזר (עתידית):

```sql
-- DRAFT ONLY
-- CREATE TABLE admin_property_inspect_grants (
--   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--   actor_id uuid NOT NULL REFERENCES profiles(id),
--   property_id uuid NOT NULL REFERENCES properties(id),
--   reason text NOT NULL,
--   granted_by uuid NOT NULL REFERENCES profiles(id),
--   expires_at timestamptz NOT NULL,
--   created_at timestamptz DEFAULT now()
-- );
```

אלטרנטיבה זמנית: המשך `is_admin()` ל־SELECT מטא-דאטה בלבד, עם **מניעת** `INSERT/UPDATE/DELETE` על `properties`, `property_units`, `leases`, `tenants` אלא דרך מסלולי בעלות/שיתוף (כבר חלקית קיים ב־ownership guard).

### B. גישה עסקית לאדמין-נציג

לא להעניק אוטומטית לכל `is_admin()`. רק:

- `property_shares.permission_level IN ('edit','admin')`, או
- `auth.uid() IN (broker_id, owner_id)`.

### C. כספים

```sql
-- DRAFT: policy on finance_ledger_entries
-- USING (
--   public.owns_property(property_id)
--   OR public.has_property_share(property_id, ARRAY['edit','admin'])
--   OR EXISTS (
--     SELECT 1 FROM admin_finance_view_grants g
--     WHERE g.actor_id = auth.uid() AND g.property_id = finance_ledger_entries.property_id
--       AND g.expires_at > now()
--   )
-- );
```

**לא** לפתוח SELECT על ledger לכל `is_admin()` ללא grant.

### D. Audit

הרחבת `admin_audit_log` (קיים ב־Sprint E) לאירועים:

- `admin_property.inspect_open`
- `admin_property.finance_view`
- `admin_property.business_workspace_link`

RPC מומלץ:

```sql
-- DRAFT: SECURITY DEFINER, auth.uid() required
-- admin_log_property_access(p_property_id uuid, p_action text, p_meta jsonb)
```

נקרא מ־Edge או מ־trigger על SELECT רגיש (עם זהירות לביצועים).

---

## מיפוי ל־UI (ענף scaffold)

| יכולת UI | שרת נדרש |
|----------|-----------|
| `/admin/properties/:id` overview | SELECT מטא-דאטה + יחידות; אדמין ללא grant עדיין OK בפיילוט אם RLS קיים |
| טאב שוכרים — PII | הסתרה ב־FE; בשרת: הגבלת עמודות או view מוסך |
| טאב finance | ledger רק עם grant + flag מוצר |
| כפתור «מרחב ניהול עסקי» | ללא שינוי RLS — מסלול ברוקר הקיים |

---

## בדיקות קבלה לפני Production

1. משתמש `admin` ללא שיתוף: יכול לראות רשימת נכסים, **לא** לעדכן שורה ב־`properties`.
2. משתמש `admin` עם שיתוף `view` בלבד: **לא** נפתח מרחב עסקי עם עריכה.
3. גישה ל־ledger נכשלת ב־API ללא grant גם אם UI מוסתר.
4. כל פתיחת drill-down רגיש נרשמת ב־audit (לאחר מימוש).

---

## קישורים

- מלאי: `docs/WP_ADMIN_PROP_INVENTORY_HE.md`
- תוכנית אב: `docs/MASTER_DEVELOPMENT_PROGRAM_HE.md` (WP-ADMIN-PROP = DEVELOPMENT)