# שלב 4 — הוראות בעלים (ייבוא חוזים)

## Preflight (קריאה בלבד)

הדביקו את `sql/stage4-persist-preflight-summary.sql` — כל השורות `ok = true`.

## שער שרת

**הערה:** `supabase db query` מהסביבה הנוכחית רץ כ-**read-only** — יש להדביק ב-**SQL Editor** עם משתמש מלא:

```sql
BEGIN;
DO $guard$
DECLARE changed integer;
BEGIN
  UPDATE public.lease_persist_runtime
  SET writes_enabled = true, updated_at = now()
  WHERE singleton AND writes_enabled IS FALSE;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'Expected exactly one disabled runtime row'; END IF;
END $guard$;
COMMIT;
SELECT writes_enabled, updated_at FROM public.lease_persist_runtime WHERE singleton;
```

צפוי: `writes_enabled = true`.

אימות:

```sql
SELECT writes_enabled, updated_at FROM public.lease_persist_runtime WHERE singleton;
```

## Vercel (חובה לשמירה מהממשק)

1. [nexestate_v2](https://vercel.com) → Settings → Environment Variables.
2. Production: `VITE_ENABLE_AI_LEASE_PERSIST` = `true` (לא Preview/Dev אם לא נדרש).
3. **אל תשנו** `VITE_ENABLE_FINANCE_LEDGER` (נשאר כבוי).
4. Deployments → Redeploy **Production** מ-`main` (ענף אחרי מיזוג #244: `ef5f7f1` ומעלה).

## אימות באתר

1. התחברות כברוקר/בעלים.
2. `https://www.nexestate.co/broker/lease-import`
3. אין הודעה «כתיבה עסקית לשרת כבויה» לפני שמירה.
4. **עדיין אל תשמרו** עד קריאת `FIRST_REAL_LEASE_IMPORT_HE.md`.

## חוזה ראשון — צעדים קצרים

| שלב | פעולה |
|-----|--------|
| מסך | `/broker/lease-import` |
| העלאה | PDF/DOCX של הסכם אחיד |
| בדיקה | נכס, יחידה, שוכר, תאריכים, שכירות, מע"מ — רק מה שבמסמך |
| סוג פעולה | **עדכון חוזה** = אותו שוכר; **החלפת שוכר** רק במפורש; לא ליצור שוכר כפול |
| כפילות | אם שוכר/יחידה כבר מזוהים — אל תאשרו «חדש» בלי כוונה |
| שמירה | אשרו פעם אחת; המתינו להודעת הצלחה |
| הצלחה | כרטיס חוזה/יחידה מעודכן; שורה ב-`lease_rental_history` |
| כשל | אין ללחוץ שוב מיד; רענון + בדיקת ספירות SQL; אם צריך — `stage4-persist-disable-server-gate.sql` |

```sql
SELECT count(*) FROM public.leases;
SELECT operation, executed_at, lease_id, tenant_id, unit_id FROM public.lease_rental_history ORDER BY executed_at DESC LIMIT 5;
```

## כיבוי חירום

1. `sql/stage4-persist-disable-server-gate.sql`
2. הסירו/כבו `VITE_ENABLE_AI_LEASE_PERSIST` ב-Vercel + redeploy.