# NexEstate — מדריך בעלים: אימות ופריסה (מסמך יחיד)

**פרויקט:** Supabase `ynpdtbgmbunntckqmcaf` · אתר `https://nexestate.co` · Vercel `nexestate_v2`  
**אין לבצע שום שינוי בפרוד מהמסמך הזה בלי סימון GO מפורש לכל שלב.**

---

## 1. גיבוי ו-PITR (לפני כל מיגרציה)

1. התחברו ל-[Supabase Dashboard](https://supabase.com/dashboard/project/ynpdtbgmbunntckqmcaf).
2. **Project Settings → Database → Backups** — ודאו שיש גיבוי אוטומטי **בתוך 24 שעות** (תאריך/שעה).
3. **אותו מסך או Add-ons:** אם מופיע **Point-in-Time Recovery (PITR)** — רשמו האם פעיל. אם אין — **אין להניח שחזור נקודתי**; רק snapshot.
4. לפני מיגרציה גדולה: **Database → Backups → Download** (אם זמין) או תיעוד מצב לפני השינוי.

**NO-GO:** אין גיבוי עדכני ואין אישור עסקי להמשך.

### הרשאות CLI (חסימה נוכחית 2026-12-09)

אסימון Supabase ב-CLI חסר:

- `database_write` — מיגרציות / `migration list`
- `edge_functions_write` — פריסת Edge

צור **scoped PAT** ב-Dashboard עם הרשאות אלו לפרויקט `ynpdtbgmbunntckqmcaf` בלבד, אחר כך `npx supabase login`.

שאילתות READ-ONLY להדבקה: `scripts/production-dashboard-preflight.sql`

---

## 2. שאילתות READ-ONLY (SQL Editor — ללא INSERT/UPDATE)

הריצו בנפרד, שמרו תוצאות לפני ואחרי כל פריסה:

```sql
-- היסטוריית migrations
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version DESC LIMIT 40;

-- חוזים חתומים בלי PDF (חתימה #51)
SELECT count(*) AS signed_no_pdf
FROM signing_links
WHERE status = 'signed' AND coalesce(pdf_url, '') = '';

-- בניין/נכס שאסור שיופיע בשיווק ציבורי (#49) — התאימו שמות טבלאות לאחר מיגרציה
SELECT ml.id, ml.status, p.title, p.visibility, p.featured
FROM marketing_listings ml
JOIN properties p ON p.id = ml.property_id
WHERE ml.status = 'published'
  AND (p.visibility IS DISTINCT FROM 'public' OR coalesce(p.featured, false) = false);

-- Role guard: האם קיימים triggers (אחרי #34)
SELECT tgname FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
WHERE c.relname = 'profiles' AND NOT t.tgisinternal;
```

---

## 3. סדר פריסה מאושר (ללא כפילויות ישנות)

**אל תפרסו `#7` / `#3` / `#5` / `#6` — הם הוחלפו ב:**

| סדר | PR מודרני | מחליף | מה נפרס |
|----:|-----------|--------|---------|
| **1** | **#49** | — | RLS שיווק ציבורי · `4c10ce1` |
| **2** | **#34** | ~~#7~~ role guard | מיגרציה `20261208150000_profiles_role_guard.sql` |
| **3** | **#35** | ~~#3~~ notify-share | Edge `notify-share` · SHA `7b79d5b9` + מיגרציית idempotency אם בענף |
| **4** | **#28** | — | 3 מיגרציות marketing + Storage bucket |
| **5** | **#50** | — | 2 מיגרציות messaging/share + Edge `send-tenant-messages` |
| **6** | **#36** | ~~#5~~ signing RPC | `20261208160000_rpc_signing_public_minimal.sql` |
| **7** | **#51** | — | Edge `complete-signing` + `generate-agreement-pdf` · קוד `c802a8a` |
| **8** | **#37** | ~~#6~~ כספת | `20261017130000_tenant_document_files.sql` + פריסת פרונט |
| **9** | **#21** + **#52** | — | `renew_lease_with_finance_atomic` + finance drafts — **רק staging**, דגלים כבויים בפרוד עד GO נפרד |

**#51** יכול לעלות **בלי** #36/#37 (PDF עמודות אופציונליות). **#35** אחרי **#34** מומלץ.

---

## 4. תלויות בין PRs (תמצית)

- **#49** לפני פרסום marketing בפרוד.
- **#34** לפני הרשמות/שדרוג role בפרוד.
- **#35** דורש קוד Edge חדש; לא להשאיר `notify-share` legacy.
- **#28** / **#50** — דגלי Vercel כבויים עד DB+Edge.
- **#52** + **#21** — אין `VITE_ENABLE_FINANCE_LEDGER` + `VITE_ENABLE_LEASE_RENEWAL` יחד בפרוד בלי RPC אטומי.

---

## 5. GO / NO-GO

**GO** לשלב בודד כש: גיבוי מאומת · שאילתות READ-ONLY תועדו · בדיקות מקומיות/ staging של אותו PR PASS · ref נכון.

**NO-GO:** `db push` גורף · שני מופעי Edge ישנים · מיגרציה כפולה (#7 וגם #34) · שינוי נתונים עסקיים · סליקה/חשבוניות אמיתיות.

---

## 6. אחרי כל פריסה (smoke)

| שלב | פעולה |
|-----|--------|
| DB | הרצה מחדש של שאילתות §2; השוואה לפני/אחרי |
| #34 | הרשמה broker; ניסיון self-admin נכשל |
| #35 | `POST notify-share` ללא JWT → 401 |
| #51 | לינק בדיקה: חתימה עברית, `signature_saved`, PDF או regenerate |
| #28 | דף `/listings` — אין נכס מנוהל שלם כמודעה |
| #50 | שליחה פנימית לנמען בדיקה בלבד; ללא Resend עד דומיין |

---

## 7. התאוששות

- **Edge:** שחזור גרסה קודמת מ-Dashboard → Edge Functions (גיבוי לפני deploy).
- **DB:** שחזור מ-snapshot; **לא** מחיקת `signing_links` / `signature_data`.
- **דגלים:** כיבוי `VITE_ENABLE_*` ב-Vercel → redeploy מיידי אם UI שבור.

---

## 8. מה כבר מוכן מקומית (לא בפרוד)

| מודול | SHA | בדיקות |
|--------|-----|--------|
| Finance #52 | `62b7b8b`+ | ledger/meter/PW |
| Signing #51 | `c802a8a` | 13/13 (ללא חזרה אם ללא שינוי קוד) |
| Marketing #28 | `31ac083` | PW 6/6 |
| Messaging #50 | `18f94b0` | 20+23+PW 6/6 |

**פרוד:** לא הוחל במהלך המשימה.