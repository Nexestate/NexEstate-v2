# PR #21 Draft — חידוש חוזים עם חתימה (אישור פריסה עתידי)

**ענף:** `prep/lease-renewal-ui-rpc` (מקודם גם ל-`prep/lease-renewal-rpc-migration` — head של PR #21)
**סטטוס:** Draft — **לא למיזוג ול-Production ללא אישור**. יעד פרוד עתידי: `ynpdtbgmbunntckqmcaf`.

## מה נוסף בגל זה

| נושא | מימוש |
|------|-------|
| **תיקון אבטחה** | `renew_lease_atomic` היה `SECURITY DEFINER` ללא בדיקת בעלות — כל משתמש מחובר יכול היה לחדש/לסגור כל חוזה. כעת `can_manage_lease` (manager / בעל נכס / admin), anon חסום |
| טיוטת חוזה חדשה | `p_require_signature` — החוזה החדש נשמר לא פעיל עד חתימה; החוזה הקודם נשאר פעיל ולא משתנה |
| העתקת תנאים | אמצעי תשלום, יום תשלום, תדירות, צ׳קים, פיקדון, ערבויות, הצמדה, העלאות, הנחת תשלום מראש, סימון יחידה, ציוד, תנאים מיוחדים, תקופת הודעה |
| לא מועתק | חתימה, `agreement_signed_at`, `agreement_document_url`, `documents`, מספר חוזה, סדרת צ׳קים קיימת |
| מניעת כפילות | `lease_already_renewed` — חידוש אחד לכל חוזה |
| שליחה לחתימה | `create_lease_renewal_signing_link` — `signing_links.lease_id`, `agreement_type='lease_renewal'`, טקסט תנאים, תוקף 14 יום, החזרת קישור פתוח קיים (ללא כפילות) |
| דף חתימה | `/sign/:token` מציג «הסכם חידוש שכירות» + תנאים (`get_lease_renewal_terms_by_token`, ציבורי ומוגבל לטוקן); RPC של #36 ללא שינוי |
| שמירת עותק חתום | טריגר `signing_links_sync_lease`: בחתימה → `agreement_signed_at` על **החוזה החדש** + הפעלה אם התקופה התחילה + סגירת הקודם; ביצירת PDF → `agreement_document_url` + `documents` של החוזה החדש בלבד |
| הפעלה מתוזמנת | `activate_due_scheduled_leases` מדלג על חידושים שלא נחתמו; לוגיקה משותפת `activate_lease_if_due` |
| היסטוריה בכרטיס שוכר | לשונית חוזים: תג «חידוש», «ממתין לחתימת השוכר» / «נחתם <תאריך>», כפתור «קישור לחתימה», «הסכם חתום» (Signed URL מ-`signed-contracts`) |

## באג פרודקשן שנמצא בדרך (קוד בלבד — פריסת Edge דורשת אישור)

`complete-signing` שומר חתימה ואז מייצר PDF עם פונט Helvetica (WinAnsi). כל ערך בעברית (שם לקוח, כתובת) גורם ל-`pdf-lib` לזרוק → 500 → הלקוח מנסה שוב → «כבר נחתם» → **החותם רואה "שגיאה בשמירת החתימה" למרות שהחתימה נשמרה, ואין PDF**.

תיקון בענף:
- `_shared/agreement-pdf.ts`: ערכים שאינם ניתנים לקידוד מוחלפים ב-`[Hebrew - see online record]` (החתימה והמזהה נשמרים ב-PDF).
- `complete-signing`: כשל PDF/מייל אחרי שמירת החתימה לא מחזיר כישלון.
- `signingService.completeSigning`: אם ה-RPC מחזיר `false` והקישור כבר `signed` — מוצג כהצלחה.

**המשך נדרש:** הטמעת פונט עברי (fontkit + TTF) ו-RTL ב-PDF — לא בוצע.

## בדיקות (Supabase Local `127.0.0.1:54421`)

| בדיקה | תוצאה |
|--------|--------|
| `node scripts/local-lease-renewal-e2e.mjs` (קיים) | 10/10 PASS |
| `node scripts/local-lease-renewal-signing.mjs` (חדש — הרשאות, העתקת תנאים, כפילות, scheduler, קישור, חתימה ציבורית, הפעלה, אי-שינוי חוזה קודם, PDF) | 23/23 PASS |
| Playwright UI→DB `playwright.local.config.ts` (חידוש מיידי + חידוש עם חתימה ע״י שוכר בדפדפן נפרד) | 2/2 PASS |
| Vitest | 102/102 PASS |
| Build | PASS |
| Demo Playwright | 218 passed / 6 failed — אותם flakes של `main` נקי (217/7) |

הרצה: `LOCAL_E2E_SUPABASE=1 VITE_ENABLE_LEASE_RENEWAL=true VITE_USE_RENEW_LEASE_RPC=true npx playwright test -c playwright.local.config.ts` ודרוש `npx supabase functions serve --no-verify-jwt`.

## סדר פריסה עתידי (דורש אישור נפרד)

1. הצהרת יעד: `ynpdtbgmbunntckqmcaf` / `nexestate_v2` / `https://nexestate.co`.
2. גיבוי. `20261207120000_lease_renewal_rpc_prep.sql` → `DRAFT_20261209200000_lease_renewal_signing.sql` (תלוי ב-#36 עבור `get_signing_link_public_by_token`).
3. פריסת Edge `complete-signing` (תיקון ה-PDF) — ניתן לפרוס בנפרד ומוקדם, זה תיקון באג.
4. Cron / service_role ל-`activate_due_scheduled_leases`.
5. Vercel: `VITE_ENABLE_LEASE_RENEWAL=true`, `VITE_USE_RENEW_LEASE_RPC=true`.

## לא כלול (תלוי ב-Wave 4)

העתקת חיובים נלווים (`billing_charges`) לחוזה החדש — תלוי בטבלאות Finance Phase B שעדיין לא ב-main.
