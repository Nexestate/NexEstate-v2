# NexEstate — Master Work Progress (Dec 2026)

עדכון שוטף. דוח מלא: `docs/SECTION_22_HANDOVER_DRAFT.md`.

## 23.12.2026 — סבב הפעלה ידנית, שחזור Storage מהשרת, persist כבוי

- חבילת הפעלה מלאה: `docs/owner-activation-pack/README_HE.md` + SQL ב-`scripts/manual-sql-editor/` (אימות בשורות נפרדות ל-CSV). PDF סינתטי: `docs/owner-activation-pack/חוזה-בדיקת-אחסון-סינתטי.pdf`.
- שחזור מסמך אחרי רענון קורא קודם ל-Storage כשהשמירה סומנה `saved`. הודעה בעברית מבחינה בין שרת למכשיר.
- RPC מוחזק חוסם משתמש חסום/`is_active=false`. הפעלת חוזה עתידי בשרת רצה רק כש-persist דלוק, בטעינת לוח הבקרה. תיקון עסקי זמין מפאנל ההיסטוריה כשהכתיבה דלוקה.
- CI: unit-build ו-Playwright רצים על כל PR, כולל תיעוד, כדי לאפשר check מחייב בלי לחסום docs.
- persist כבוי. Stage 2/3 לא הוחלו. אין החלה מהסוכן.

## 23.12.2026 — Stage 1 Storage helper הוחל ידנית בפרוד, Verify 14/14

- **החלה ידנית** ב-SQL Editor (`ynpdtbgmbunntckqmcaf`): `stage1-storage-apply.sql` מ-#227. **Preflight** 12/12 ו-**Verify** 14/14 אצל הבעלים; **אימות MCP קריאה בלבד** תואם: חוזים 29, שוכרים 31, יחידות 30, Storage 12; `broker_or_agency_media_is_public` קיימת (SECURITY DEFINER, `search_path=public, pg_temp`); EXECUTE ל-`anon`/`authenticated`; אין EXECUTE ל-`public`; אין SELECT על טבלאות פרופיל; מדיניות `broker_public_media_public_read` משתמשת ב-helper.
- **רישום מיגרציה:** `20261219130000` **עדיין לא** ב-`supabase_migrations.schema_migrations` (MCP) — להריץ `record-stage1-migration.sql` אחרי בדיקות אפליקציה (העלאה/הורדה/תצוגה).
- **בדיקות אפליקציה:** לא בוצעו מהסוכן (אין session). הוראות מפורטות למטה בדוח זה ובתשובת הצ'אט; persist **כבוי**; Stage 2/3 **לא** הוחלו; `lease_rental_history` לא קיימת.
- **ייצוא נקודתי:** `docs/STORAGE_POLICY_POINT_EXPORT_HE.md` עודכן עם מצב אחרי החלה (גוף מדיניות ישן נשמר ל-rollback).
- **מודולים במקביל:** #228 — `PortfolioLedgerSummary` על תשלומים/דוחות (`finance_property_balances`); מרכז תחזוקה על `service_requests`.

## 23.12.2026 — מיזוג #225, Storage לא הוחל, persist כבוי

- **#225** מוזג ל-`main` כ-`b0bb454` אחרי HEAD `9f04f4b` ו-CI ירוק: unit-and-build, Playwright, Vercel. פרוד: `https://www.nexestate.co` באנדל `index-jrLEsYnp.js`, בית והתחברות 200. ספירות ללא שינוי: חוזים 29, שוכרים 31, יחידות 30, Storage 12. C1 `true`. דגל persist כבוי (`Ra` בודק רק `"true"`, והמפתח לא מופיע במפת הסביבה). טבלת היסטוריה ו-RPC אטומי לא הוחלו.
- **סקירת RPC לפני מיזוג:** SECURITY DEFINER, `search_path=public, pg_temp`, REVOKE מ-anon/PUBLIC, EXECUTE ל-authenticated בלבד. תוקנו לפני המיזוג: INSERT ישיר להיסטוריה נחסם, `approved_by_user_id` נכפה ל-`auth.uid()`, נעילת advisory, חסימת חוזה עתידי מתחרה, שחזור `end_date` בתיקון, התאמה ל-enum של פרוד. Drill מבודד 19/19. המיגרציות נשארו ב-`migrations-held` ולא רצות בפרסום.
- **Storage:** תנאי האישור המותנה התקיימו בצד הייצוא, ה-rollback המבודד, והיעדר GRANT SELECT. ההחלה עצמה נחסמה: MCP `execute_sql` רץ בטרנזקציה לקריאה בלבד; `apply_migration` לא זמין; `npx supabase` נכשל ב-spawn; ה-PAT הקיים ב-`supabase/.env.deploy.local` מחזיר 401; אין סיסמת DB ואין יצירת PAT. בפרוד עדיין `permission denied for table broker_public_profiles` גם ב-GET אנונימי לנתיב סינתטי. `20261219120000` לא הוחל.
- **מודולים:** מרכז התחזוקה קורא וכותב `service_requests` לפי RLS. Drill מבודד: בעלים יוצר ומסמן טופל, משתמש זר לא קורא ולא יוצר. כספים: `lease_payments`/`billing_charges` ריקים בפרוד, `finance_tenant_balances` מחזיר 31. דוחות קוראים חוזים ותשלומים חיים.
- **עדיין לאישור:** נתיב כתיבה תקף להחלת Storage; החלת היסטוריה; החלת RPC; הפעלת persist; ייבוא חוזה אמיתי.

## 23.12.2026 — מיזוג #223/#224 והכנת Storage, היסטוריה ושמירה אטומית

- **#223** מוזג ל-`main` כ-`7b64a5e`. **#224** מוזג אחריו כ-`2286b5c`. פרוד אחרי פריסה: `https://www.nexestate.co` באנדל `index-Hy6wJ-io.js`, התחברות 200. ספירות ללא שינוי: חוזים 29, שוכרים 31, יחידות 30, Storage 12. C1 `true`. דגל persist כבוי. טבלת `lease_rental_history` ופונקציית Storage helper לא הוחלו.
- **Storage:** helper מוחזק נבדק שוב. SECURITY DEFINER, `search_path` קבוע, בלי GRANT SELECT על טבלאות פרופיל. Drill מבודד הורחב: 42501, מדיה ציבורית, קובץ עברי תחת מפתח ASCII, משתמש זר, העלאה כפולה, rollback. ייצוא נקודתי: `docs/STORAGE_POLICY_POINT_EXPORT_HE.md`. אין החלה בפרוד.
- **היסטוריה:** המיגרציה המוחזקת הורחבה ל-append-only עם מסמכים מקושרים, סוגי אירוע, אינדקסים וחסימת UPDATE/DELETE. הפאנלים קוראים מהשרת כשהטבלה קיימת, ומסמנים היסטוריה מבודדת כשהטבלה חסרה.
- **שמירה אטומית:** RPC מוחזק `apply_lease_import_atomic` / `correct_lease_import_atomic` / `activate_due_future_lease_atomic`. הלקוח כבר לא כותב ברצף. בלי RPC השמירה נחסמת. Drill מבודד 15/15 על `postgres:17`. דגל persist נשאר כבוי.
- **מודולים:** תפוסה לפי חוזים ומועדי תחולה בכרטיסי יחידה; הבחנה בין שכירות חסרה ל-0; תגיות חוזה עתידי/פג בכרטיס שוכר.
- **PR:** https://github.com/Nexestate/NexEstate-v2/pull/225 על `04e69e8`. אין מיזוג ואין החלה בפרוד בלי אישור.
- **עדיין לאישור נפרד:** החלת Storage, החלת היסטוריה, החלת RPC, הפעלת persist.

## 23.12.2026 — עדכון סדרי עדיפויות: פיתוח לפני גיבוי מסחרי

- המערכת בשלב פיתוח. אין לקוחות מסחריים פעילים. המשתמשים הקיימים הם חשבונות בדיקה של הבעלים. הנתונים שייכים לנכס הבעלים ואינם בהכרח עדכניים.
- **אין** למחוק נתונים, לאפס מסד, לתקן ידנית חוזים/שוכרים/יחידות, לאפס סיסמת Postgres, ליצור PAT חדש או לשדרג חבילות.
- גיבוי מלא, הצפנה אוטומטית ושחזור מקיף נדחים ל**תנאי השקה מסחרית**, לא תנאי לכל שינוי בפיתוח.
- לפני שינוי רגיש: ייצוא נקודתי של הרשומות וההגדרות המושפעות, ככל שהגישה הקיימת מאפשרת.
- מיגרציות, כתיבה עסקית ודגלים בפרוד עדיין דורשים אישור מרוכז. פירוט: `docs/OWNER_APPROVAL_PACK_HE.md`.

## 23.12.2026 — בדיקת בעלים נוספת: היסטוריה, שמירה וחוזה עתידי (**#221 MERGED** · `c931f02` · `main`)

- **P0 שמירה:** כשל Storage כבר לא חוסם את הפעולה העסקית. בחירת יחידה מהמערכת משלימה את רשומות הקטלוג, כך שהשמירה לא נכשלת בגלל מספר יחידה חסר במסמך. השמירה המבודדת עובדת אחרי ארבעת שלבי הייבוא. במצב הדגמה נשמרו חוזה חדש, עדכון חוזה קיים, החלפת שוכר מיידית, חוזה עתידי וסיום מוסכם של החוזה הקודם. הנתונים נשארו אחרי רענון. שמירה כפולה נחסמה.
- **היסטוריית שכירות:** אירוע החלפה מתועד עם שוכר/חוזה קודם וחדש, נכס ויחידה, תאריך ביצוע ותחולה, מבצע ומאשר, סיבה, הערות, לפני/אחרי ומסמך. מוצג בכרטיס יחידה, שוכר, חוזה וביומן פעילות הנכס. כרטיס יחידה מציג רק את היסטוריית אותה יחידה. חוזים ושוכרים קודמים לא נמחקו. חובות השוכר הקודם לא הועברו.
- **חוזה עתידי:** לפני הפעלה נבדקים מחדש חפיפה, שינוי החוזה הקודם, שיוך היחידה לנכס, חוזה עתידי מתחרה וזמינות יחידות. לפני מועד התחולה השוכר לא מוחלף. חוזה עתידי עם תחילה שאינה אחרי היום נחסם ב-`future_start_required`. סיום החוזה הקודם דורש אישור מפורש.
- **מע״מ בחוזה האחרון:** סעיף 7.2 כותב 2,000 ₪ לחודש + מע״מ. סעיף 7.1 כותב 25 ₪ למ״ר + מע״מ על כ-100 מ״ר, כלומר 2,500. הסכום המוסכם לא שונה אוטומטית. הסתירה מוצגת עם המקורות.
- **ממשק:** שלב האישור מציג סיכום קומפקטי, פעולות נפרדות, מה ישתנה ומה יישמר. תצוגת המסמך נשארת בשלב הבדיקה. כשל Storage נשאר גלוי עם ניסיון שמירה חוזר, בלי עקיפת הרשאות.
- **בדיקות מבודדות:** Vitest ממוקד 37/37. `tsc -b` ובניית Production עברו. Playwright מקומי לייבוא 5/5. בדפדפן נבדקו חוזה חדש, עדכון, החלפה מיידית, החלפה עתידית, סיום מוסכם, היסטוריה, טיוטה, שמירה כפולה, חסימת Storage וחסימת חוזה רטרואקטיבי.
- **פרודקשן נקרא בלבד:** `https://ynpdtbgmbunntckqmcaf.supabase.co`. חוזים 29, שוכרים 31, יחידות 30. C1 `true`. אין כתיבה עסקית, אין מיגרציית Storage, אין ספק AI חיצוני.
- **פרסום:** [#221](https://github.com/Nexestate/NexEstate-v2/pull/221) מוזג ב-squash ל-`main` כ-`c931f02` (מקור `845addd`). CI/Vercel ירוק לפני המיזוג. פרוד אחרי פריסה: `https://www.nexestate.co` באנדל `index-Di7En7oc.js`, HTTP 200. ספירות אחרי פרסום ללא שינוי: חוזים 29, שוכרים 31, יחידות 30, C1 `true`.
- **כתיבה עסקית:** `VITE_ENABLE_AI_LEASE_PERSIST` לא מופעל בפרוד. השמירה בפרוד היא UI + טיוטות עד אישור נפרד. פירוט: `docs/LEASE_IMPORT_END_TO_END_STATUS_HE.md`, `docs/OWNER_APPROVAL_PACK_HE.md`.
- **תיעוד:** [#220](https://github.com/Nexestate/NexEstate-v2/pull/220) ו-[#216](https://github.com/Nexestate/NexEstate-v2/pull/216) — אין למזג עיוור. #220 הוא MASTER ישן בלבד. #216 ישן מ-main ומיזוג שלו היה מחזיר קוד אחורה; הצילומים ו-OWNER_REVIEW כבר ב-main.
- **עדיין חסום לאישור:** מיגרציית Storage מוחזקת; טבלת היסטוריה מוחזקת; כתיבת חוזים לפרודקשן; זהות GitHub `Adwrks365`; #144/#149 HOLD. גיבוי מסחרי מלא נדחה להשקה.
- **מגבלות:** #118 ללא שינוי · #144/#149 HOLD · C1 פעיל · Video Studio כבוי בפרוד · מיגרציה 62000 לא · אין שינוי ב-29 החוזים הקיימים.

## 23.12.2026 — מחזור חיים, התאמה ושמירה מבודדת (**#219 MERGED** · `9a64988` · ענף `feature/lease-lifecycle-import`)

- **#219 פורסם.** פרוד נבדק שוב: באנדל `index-B99T-Enx.js`, התחברות 200. ספירות ללא שינוי: חוזים 29, שוכרים 31, יחידות 30. `support_reply_send_disabled=true`.
- **ייבוא כמנגנון עדכון:** בחירת יחידה קומפקטית עם חיפוש, סינון תפוסה, שטח, קומה וגלילה פנימית. יחידה תפוסה אינה חסומה. החלפת שוכר, חוזה עתידי והחלפת חוזה מציגים מועד סיום מוסכם ואישור מפורש. השלמת מידע לחוזה קיים אינה מבקשת סיום.
- **התאמה:** ח.פ./ת.ז. קודמים לשם. התאמת יחידה חלשה מסומנת חלקית ואינה נבחרת אוטומטית. שיוך לפי מזהה פנימי.
- **שמירה מבודדת:** החלפת שוכר, חוזה עתידי, הפעלה אידמפוטנטית לפי Asia/Jerusalem, ביטול חוזה עתידי, בלי מחיקת שוכר/חוזה קודם ובלי העברת חובות. כתיבת פרודקשן נשארת חסומה.
- **דיוק טקסט:** מטריצה סינתטית 58/58, held-out 29/29, 0 חסרים/שגויים/מומצאים. זה דיוק טקסט, לא OCR של חוזה אמיתי.
- **בדיקות:** Vitest 565/565. Playwright מקומי 26/26 בדסקטופ ו-4/4 במובייל 390. באנדל QA מקומי `index-CoddEG3z.js`.
- **PR:** https://github.com/Nexestate/NexEstate-v2/pull/221 על `f129f28`. CI: unit-and-build, Playwright, Vercel Preview — ירוק. Preview: https://nexestatev2-git-feature-lease-lifecycle-import-nexus-d804.vercel.app
- **ספקים:** השוואה מאומתת ב-`docs/LEASE_IMPORT_PROVIDER_COMPARISON_HE.md`. אין הפעלת API חיצוני.
- **עדיין חסום:** זהות GitHub הפעילה `Adwrks365`; חסר `supabase/.env.backup.local`; מיגרציית Storage מוחזקת; #216 לא למזג; #220 תיעוד פתוח.
- **unit-build:** מומלץ להפוך לבדיקה מחייבת ב-Protect main אחרי PR ירוק. אין הרשאת admin לשינוי ruleset מחשבון `Adwrks365`.
- **מגבלות:** #118 ללא שינוי · #144/#149 HOLD · C1 פעיל · Video Studio כבוי בפרוד · מיגרציה 62000 לא · אין שינוי בנתונים עסקיים קיימים.

## 23.12.2026 — בדיקת בעלים אחרי #215/#217 (**#217 MERGED** · `bb414d5` · ענף `feature/owner-qa-import-sidebar`)

- **ייבוא סמנטי:** נוספה שכבת הבנה אחרי ה-regex. מספר סעיף אינו סכום. סעיף גובר קובע תשלום חודשי בפועל. מע״מ, שטחים משותפים, גוש/חלקות, אופציה, חשמל נפרד ונספח מחולצים עם עמוד וסעיף כשאפשר. כסף מעוגל לשתי ספרות. שטח ברוטו מפורש אינו נדרס.
- **חוזה מקומי לבדיקת קבלה:** הקובץ המורשה נשאר מחוץ ל-Git. במחשב זה זוהה כמסמך תמונה בלי שכבת טקסט ב-Node; בדפדפן בוצע OCR מקומי של 6 עמודים. אחרי התיקון השדות העסקיים הקריטיים תואמים לנתוני האמת שנמסרו לבדיקה. החוזה לא נשלח לספק חיצוני.
- **יחידה:** מספר יחידה חסר אינו חוסם. אפשר לבחור יחידה קיימת מהנכס, עם הבחנה בין מקור המסמך למקור המערכת.
- **תפריט ועיצוב:** קטגוריות 16px/600, פריטים 14px/500, אייקוני קטגוריה, הפרדת ראשי / ניהול נדל״ן / שיווק ותיווך / ניהול עסקי / חשבון. `dark:` עוקב אחרי מחלקת `.dark`. באנר ההדגמה קריא במצב בהיר וכהה. ברירת המחדל למשתמש חדש נשארת בהיר; העדפה שמורה לא אופסה.
- **ייבוא UX:** תצוגה דו-עמודתית, PDF דביק, סרגל קומפקטי, חריגים קודם, בחירת יחידה. כשל שמירת Storage נשאר גלוי.
- **בדיקות:** Vitest 557/557. Playwright מקומי 14/14 וחבילת CI 28/28. fixtures סינתטיים אנונימיים בלבד.
- **עדיין חסום:** זהות GitHub הפעילה `Adwrks365`; חסר `supabase/.env.backup.local`; כתיבת חוזים ותחזוקה בפרודקשן; מיגרציית Storage מוחזקת; ספק AI חיצוני כבוי עד אישור.
- **מגבלות:** #118 ללא שינוי · #144/#149 HOLD · #216 לא למזג · C1 פעיל · Video Studio כבוי בפרוד · מיגרציה 62000 לא · אין שינוי בנתונים עסקיים קיימים.

## 23.12.2026 — סבב המשך אחרי #215 (**#215 MERGED** · `3d56fe1` · ענף `feature/p0-p1-round-20261223`)

- **#215 פורסם.** פרוד קודם אומת: באנדל `index-DHDSYBcT.js`. ספירות עסקיות: חוזים 29, שוכרים 31, יחידות 30. Storage נקרא מחדש: 11 אובייקטים. C1 `true`.
- **#216** נשאר פתוח ומתנגש כי הענף כולל קומיטים שכבר מוזגו ב-squash של #215. אין למזג אותו כמו שהוא.
- **GitHub:** פעולות הפיתוח עדיין רצות כ-`Adwrks365`. תוכנית הפרדה ברמת הפרויקט: `docs/GITHUB_ACCOUNT_SEPARATION_HE.md`. אין שינוי הגדרות גלובליות.
- **גיבוי:** Direct הוא IPv6 ו-Docker לא מגיע אליו. Session pooler `:5432` זמין כחלופה. חסר עדיין `supabase/.env.backup.local`. מיגרציות מוחזקות לא הוחלו.
- **ייבוא:** מטריצת held-out על טקסט: 29/29 שדות, 0 חסרים/שגויים/מומצאים, 53ms. זה דיוק חילוץ, לא OCR. OCR מקומי: מסמך דו־לשוני 2 עמודים — 14 שדות מזוהים, חסרים שטח/הצמדה/ערבות/ביטוח/אופציה; סריקה מסחרית 6 עמודים — חסר ביטוח בלבד מתוך השדות הקריטיים שנבדקו; חוזה מקומי קשה 5 עמודים, 40 שנ׳, טקסט 8749 תווים, חסרים תאריך סיום, יחידה, הצמדה, ערבות, ביטוח ואופציה. ספקים חיצוניים לא הופעלו.
- **שמירה אטומית:** נבדקה בזיכרון וב-Docker `postgres:17` מבודד. כשל באמצע מחזיר rollback, מפתח כפול נדחה, תפוסה ודמי שכירות מתעדכנים, תשלום לא נגזר מחוזה. כתיבת פרודקשן נשארת חסומה.
- **תחזוקה:** במצב הדגמה הנכסים נבחרים מרשימה. בחיבור Supabase הקריאות נקראות מ-`service_requests`. יצירת קריאה בפרודקשן נשארת חסומה.
- **בדיקות:** Vitest 553/553, `tsc` עבר, Playwright CI 21/22 ואז בדיקת המובייל שנכשלה עברה בנפרד.
- **unit-build:** חמש הריצות האחרונות ירוקות. מומלץ להפוך אותו לבדיקה מחייבת ב-Protect main אחרי PR ירוק. ל-`Adwrks365` אין הרשאת admin לשינוי ruleset.
- **מגבלות:** #118 ללא שינוי · #144/#149 HOLD · C1 פעיל · Video Studio כבוי · מיגרציה 62000 לא · אין שינוי בנתונים עסקיים קיימים.

## 22.12.2026 — סבב בדיקת בעלים (**#214 MERGED** · `be2a2ae` · **#215 OPEN** · ענף `feature/p1-owner-review`)

- **#214 פורסם.** CI ירוק על `9425058`: unit-and-build, Playwright, Vercel Preview. פרוד: `https://www.nexestate.co` באנדל `index-DM1onoyp.js`, התחברות 200, בלי «זכור אותי». ספירות ללא שינוי: חוזים 29, שוכרים 31, יחידות 30, Storage 10, C1 `true`.
- **#215 פתוח:** https://github.com/Nexestate/NexEstate-v2/pull/215. על `2350a87` עברו unit-and-build, Playwright ו-Vercel Preview. Playwright נכשל קודם כי הבדיקה חיפשה כותרות ישנות אחרי קיצור הכותרות. הבדיקה עודכנה. המשך מקומי: הוסרו כותרות כפולות בנכסים/חוזים/תחזוקה, נוספה היסטוריית תיקונים בייבוא, ותוכנית השמירה מציגה שדות ללא שינוי. אין מיזוג לפני CI ירוק על הקומיט האחרון.
- **גיבוי:** Docker `postgres:17` בלבד. חסר `supabase/.env.backup.local`. הוראות: `docs/BACKUP_OWNER_STEPS_HE.md`. מיגרציות מוחזקות לא הוחלו.
- **ייבוא טקסט סינתטי (9 מסמכים, 58 שדות):** לפני הסבב 54/58 = 93.1%, חסרים 2, שגויים 2, 50–74ms. אחרי: 58/58 = 100%, חסרים/שגויים/מומצאים 0, 45–75ms. לפי שדה אחרי התיקון: כל השדות 100%. זה דיוק טקסט, לא OCR.
- **OCR מקומי על תמונה סינתטית:** 7/7 שדות, OCR כ-1.6–2.0 שנ׳, סה״כ כ-2.0–2.5 שנ׳. גם אחרי הקטנה, ניגודיות נמוכה וסיבוב קל. ספקים חיצוניים חסומים. שמירה עסקית עדיין טיוטה.
- **ייבוא מקצה לקצה:** תוכנית שמירה אטומית מוצגת בשלב האישור; כשל כתיבה מחזיר את הצילום הקודם. עדכון רשומות עסקיות עדיין חסום.
- **עיצוב מקומי:** כותרת אחת בראש המסך, באנר תיק בשורה אחת, טבלאות צפופות יותר. תחזוקה מסומנת כמצב הדגמה/מקומי. צילומים ותרחישים: `docs/OWNER_REVIEW_2026-12-22.md`.
- **בדיקות:** Vitest 548/548, build עבר. Playwright מקומי של חבילת CI: 22/22.
- **מגבלות:** #118 ללא שינוי · #144/#149 HOLD · C1 פעיל · Video Studio כבוי · אין iCount · אין push ישיר ל-main.

## 22.12.2026 — סבב המשך (**#213 MERGED** · `5f84b14` · ענף `feature/p1-import-design-modules`)

- **#213 פורסם לפרודקשן.** CI: unit-build, Playwright, Vercel Preview — ירוק על `bacc716`. מסך ההתחברות החי בלי «זכור אותי». הבאנדל מוחק רק `nexestate-remember-login`. ספירות פרוד ללא שינוי: חוזים 29, שוכרים 31, יחידות 30, Storage 10, C1 kill switch `true`.
- **גיבוי:** `pg_dump` 17.12 זמין דרך Docker `postgres:17` (winget נחסם ב-403). שחזור סינתטי מבודד עבר: פענוח, sha256, 2 שורות probe. גיבוי פרוד מלא עדיין חסום כי חסר `supabase/.env.backup.local`. מיגרציות מוחזקות לא הוחלו.
- **ייבוא:** תיקון צדדים באנגלית, תאריכי «תחילה/סיום», נספח «תאריך תחולה», יחידה דו-ספרתית, ומניעת שכירות משנה או ממחיר למ״ר. מטריצת טקסט סינתטית: 27/27 שדות, כ-100ms. זה לא OCR של סריקה. ספקים חיצוניים חסומים. שמירה עסקית עדיין טיוטה, לא חוזה.
- **עיצוב מקומי:** כרטיסים צפופים יותר, בלי כותרת אנגלית כפולה, דשבורד בלי כרטיסי KPI שחוזרים על ההירו. לוגו לא הוחלף. טרם פורסם.
- **מודולים:** תחזוקה/ספקים מסומנים כמקומיים; תשלומים במצב הדגמה מסומנים במפורש. כרטסת כספים כבויה בלי הדגל.
- **בדיקות:** Vitest 544/544, build עבר. unit-build עדיין לא required check.
- **סריקת היסטוריה:** אין `BEGIN PRIVATE KEY`. ערכי סוד לא הודפסו.

## 22.12.2026 — אישור פיתוח P0–P3 (**#212 MERGED** · `8c7ef27` · ענף `feature/p0-p1-foundation-import`)

- **#212 ממוזג ל-main.** טיוטת אמת לייבוא פורסמה. הייבוא עדיין **לא** מסומן מושלם.
- **נתונים עסקיים קיימים אינם מעודכנים.** אין תיקון ידני של 28 בסיסי מע״מ, 11 חוזים שפגו, או 29 החוזים. רענון הנתונים יתבצע בהמשך דרך ייבוא חוזים מבוקר.
- **ייבוא חוזים בראש סדר העדיפויות** במקביל לאבטחה וגיבוי. ארכיטקטורת ספקים מקומית: `docs/LEASE_IMPORT_PROVIDER_ARCHITECTURE_HE.md`. ספקים חיצוניים חסומים.
- **דשבורד:** מדדי הירו לחיצים; מונה חוזים אינו נחתך אחרי 8; מוצגים חוזים שפגו וחוזים שמסתיימים בתוך 90 יום, בלי סגירה אוטומטית.
- **סיסמה:** הוסר מנגנון `nexestate-remember-login`. תיבת «זכור אותי» הוסרה ממסך ההתחברות.
- **גיבוי:** עדיין חלקי. אין `pg_dump`. הוראות בעלים: `docs/BACKUP_OWNER_STEPS_HE.md`.
- **מיגרציות מוחזקות:** Storage helper ו-tenant auth uid — לא הוחלו. אימות מבני: `docs/HELD_MIGRATIONS_ISOLATED_VALIDATION_HE.md`.
- **Ruleset Protect main:** פעיל. אין דרישת status checks עדיין.
- **מיתוג חי לא הוחלף.** שיווק/תיווך/אתר ציבורי נשמרים.
- **מגבלות:** PR #118 ללא שינוי · #144/#149 HOLD · C1 kill switch פעיל · Video Studio כבוי · מיגרציה 62000 לא · אין iCount · אין push ישיר ל-main.

## 21.12.2026 — גל 11–12, חלק ג׳ (**טיוטת אמת P0 · עיצוב התחלה · Playwright · גיבוי** · **#212 MERGED** · `8c7ef27`)

- **מסלול A — טיוטה = אמת:** מיזוג סינכרוני ב-`useAiLeaseImportQueue`, כתיבת `fieldReview` ל-`extraction`, סשן שמירה מורחב. Vitest: `leaseImportDraftApply`, `queueItemPatchMerge`.
- **Playwright:** `e2e/lease-import-draft-truth.spec.ts` — 9 תרחישי התמדה + בידוד מפתחות `nexestate-ai-lease-queue-meta:{userId}` + עריכות רצופות. עזרי `e2e/helpers/leaseImportDraft.ts`, `leaseImportReviewDrain.ts`. CI: `.github/workflows/playwright-qa.yml` (מצב הדגמה).
- **מסלול D (התחלה):** תוויות «דמי שכירות» במקום שכ״ד בטפסי שוכר/יחידה/דוחות; `BrokerWorkspaceShell` / `theme.css` כבר מכילים רמות כותרת Bspace.
- **מסלול C:** גיבוי 18.12 **קיים** ב-`%USERPROFILE%\NexEstate-prod-backups\2026-12-18T06-33-15` (schema+data public ~670KB, MANIFEST sha256; **ללא** אובייקטי Storage). סקריפט `discover-backup-tools` חיפש קודם רק תת-תיקיות repo — תוקן. אין `pg_dump` ב-PATH; אין `.env.backup.local` לגיבוי חדש.
- **מסלול B/E:** מטריצת דיוק מלאה ומודולים עסקיים — ממשיכים; ייבוא **לא** מסומן מושלם.
- **פרסום:** מיזוג **#212** רק אחרי ירוק Playwright מקומי/CI + Vercel Preview (ללא מיגרציות מוחזקות).

## 21.12.2026 — גל 11–12, חלק ב׳ (**ניווט, תפריט, סריקה, דיוק, בדיקה** · **#210 MERGED** · `b9cf8ee`)

- **חוזי נכס:**
  - "חוזה חדש", "ייבוא חוזה" ו"טיוטות ייבוא" עם מונה.
  - כניסה מנכס/יחידה/שוכר מעבירה הקשר.
  - "חזרה לחוזי הנכס" עם `returnTo` מאומת (`/broker/` בלבד).
- **תפריט צד:**
  - עריכה ושחזור בתפריט אפשרויות ליד המשתמש: "התאמה אישית של התפריט", "שחזור תפריט ברירת מחדל" עם אישור.
  - תת-תפריט `text-sm`, ללא שבירה וללא הדגשה כפולה. ההעדפות הקיימות נשמרות.
- **סריקה:**
  - "סריקת עמוד N" סורקת באמת עמוד אחד (`onlyPages`). קודם היא הפעילה סריקה מלאה.
  - "עיבוד מחדש בלי סריקה".
  - "סריקה מחדש של כל המסמך" עם אישור.
- **דיוק:**
  - ח.פ./ת.ז. עם ספרת ביקורת שגויה חוסמים עד אישור או תיקון. אין תיקון אוטומטי.
  - הערך שהוצג באתר החי נכשל ב-checksum.
  - תאריך בהקשר "שנה שנייה" מייצר מועמד גזור (פחות שנה), מסומן "מחושב" ודורש אישור.
  - הוסרו מ-`pickLeaseStartDate` שני ערכים קבועים מהחוזה ששימש לבדיקה: שנת ברירת מחדל ותאריך מפורש.
- **בדיקה:**
  - חסמים כשורות קומפקטיות.
  - אישור מרוכז רק לערכים ממוקמים, ללא סתירה, לא מחושבים, ולא מזהים/סכומים/תאריכים.
  - מע״מ בשורה אחת עם 4 אפשרויות. "לא צוין" ≠ "לא חל".
  - תאריכים בפורמט DD.MM.YYYY.
  - שלב 4 מציג מה יקרה בשמירה: קובץ / טיוטה מקומית / חוזה עסקי (לא נוצר).
- **Storage (אומת 21.12, קריאה בלבד עם מפתח anon ציבורי):** `object/list` נכשל ב-`broker-public-media` וגם ב-`ai-lease-imports` עם `permission denied for table broker_public_profiles`. התיקון (`20261219130000`) עדיין מוחזק.
- **בדיקות:**
  - Vitest 526/526.
  - Playwright desktop: synthetic, wave-9 ו-nav עוברים.
  - 9 מבחני e2e ישנים נכשלים זהה גם על `origin/main` (תוויות שלבים ישנות; לא ב-CI).
- **פרוד (21.12):** המחרוזות החדשות אומתו ב-`AiLeaseImportPage-BKYLog0k.js` וב-`PropertyTenantsSection-BAJSfFyt.js`.
- **פתוח:**
  - קבלת בעלים באתר החי, עם התחברות.
  - עיצוב רוחבי וצילומי לפני/אחרי.
  - שמירה עסקית מאובטחת.
  - הייבוא **לא** מסומן מושלם.

## 21.12.2026 — גל 11–12, חלק א׳ (**חוויית ייבוא חוזה + שער בדיקה** · **#208 MERGED** · `06f7836`)

- **דיוק:** גוש 19158 נגרם מכך שהערך הקודם ניצח בתיקו. עכשיו הקריאה החדשה מנצחת והסתירה דורשת בחירה. הצמדה משובשת נבעה מ"המדדים" שזוהה כמדד, ומניקוי שאיחד מילים. נוסף גבול מילה, וטקסט משובש מוצג כ"תנאי ההצמדה דורשים בדיקה". לא בוצע שינוי רוחבי ב-OCR.
- **UX:**
  - ארבעה שלבים.
  - שלב 2: שוכר משפטי / איש קשר / רשומה במערכת בנפרד, נכס ויחידה, ונתונים מרכזיים עם הבחנה בין "כתוב" ל"מחושב".
  - שלב 3: שער בדיקה אחד (`leaseImportReviewGate`) עם מונים, פעולות לכל שדה, הודעת חסימה עם שמות הנתונים, ו"מעבר לנתון הבא".
  - שלב 4: "מה יקרה" ו"מה לא ישתנה", כפתור לפי סוג הפעולה, ומניעת שמירה כפולה.
- **Storage:** הודעת כשל חדשה, ו"נסה לשמור שוב" בלי סריקה. שורש התקלה עדיין `broker_public_media_public_read` (אומת היום), והתיקון ממתין לגיבוי מאומת ולאישור בעלים.
- **בדיקות:** Vitest 512/512, ו-Playwright synthetic בשולחן עבודה ובנייד.
- **פרוד:** `index-Cjbvt4kP.js` · `AiLeaseImportPage-BoQprqgX.js` (21.12).
- **פתוח:** קבלה על החוזה האמיתי המקומי (מטריצת דיוק ≥85%, זמנים, צילומי לפני/אחרי), עדכון חבילת האישור לגיבוי/Storage/שוכר, עיצוב רוחבי ומודולים (מסלולים C/D). הייבוא **לא** מסומן מושלם.

## 21.12.2026 — גל 10H (**שרשרת ייבוא — שורש ותיקון מבני** · **#206 MERGED** · `2469434`)

- **הוכח:** OCR ו-parser זהים בייט-לבייט ב-#197/#202/#205. הרגרסיה היא מצב ומיזוג: מטמון החזיר סריקה חוזרת, עיבוד מחדש מחק שדות, «ארוך מנצח» בעמודים, 48 «החלטות» על שדות ריקים.
- **תוקן:** ליבת מיזוג שדות אחת (שמירה + סתירות), מצבי סריקה fresh/resume, איפוס worker, מיזוג עמודים לפי איכות, פס סריקה לא דביק, ספירת החלטות אמיתית.
- **קבלה:** 8/8 שדות ב-8 ריצות; 3 סריקות באותו סשן ~37 שנ׳ כל אחת.
- **דוח:** `docs/WAVE_10H_PIPELINE_ROOT_CAUSE_HE.md` · ייבוא **לא** מסומן מושלם (אימות פרוד + Storage P0).
- **פרוד:** `index-CreBvjRp.js` · הקוד החדש מאומת ב-`AiLeaseImportPage-C9AwG7bF.js` (21.12).

## 20.12.2026 — Document intelligence wave 2 (**#188 MERGED** · `dda12dc`)

- **פורסם:** PR #188 — `entityNormalize`, תאריכים, התאמת שוכרים, UX ייבוא, הודעות Storage.
- **פרוד:** `https://www.nexestate.co` · באנדל `index-1tFsxcqU.js` (אימות 20.12).

## 20.12.2026 — Document intelligence wave 3 (**#189 MERGED** · `b1eb1e8`)

- **פרוד:** GitHub main = `b1eb1e8` · באנדל `index-DLMJMIE6.js`.

## 20.12.2026 — Wave 4 (**#190 MERGED** · `a60d648`)

- **פורסם:** יחידה מול סיומת טלפון; `vat_display`; תאריך בשם קובץ ≠ חתימה; סיכום רשומות מהמערכת; שפה רוחבית; מדריכי גיבוי/worktree; `APPROVAL_PACK_SENSITIVE_INFRA_HE.md`.
- **פרוד:** באנדל `index-Dx4G9tLy.js` (אימות 20.12).

## 20.12.2026 — Wave 5 (**#191 MERGED** · `17b928a`)

- **פורסם:** שישה כיווני מיתוג ב-`/brand-preview` בלבד; מסך אישור ייבוא מקוצר; revenueVariance + businessRuleScanner; מדריך גיבוי Dashboard/pg_dump.
- **פרוד:** באנדל `index-DbMVbhlT.js` · אימות `/brand-preview` גל 2026.

## 20.12.2026 — אימות פתיחה גל 9–12

- **GitHub `origin/main`:** `4bffbe6` — PR **#193 MERGED** (Wave 7–8).
- **פרוד (20.12):** באנדל `index-W_3iFkl6.js` — ירוק אחרי מיזוג #193.
- **ענף פיתוח:** `feature/wave-9-12-product-completion`.
- **גיבוי:** `pg_dump` עדיין לא ב-PATH; `check-pg-dump-env.mjs` מחפש ב-`Program Files\PostgreSQL`. דורש `.env.backup.local` עם URI **Direct :5432**.

## 20.12.2026 — גל 9 (**#194** · פרסום)

- **תפריט:** חוזים תחת נכס; פעולות מהירות; קריאות; PDF מלא; הקשר URL.
- **Parser:** ח.פ. checksum; תאריך תחילה; הרכב שכירות שקוף; מילת מפתח בהתאמה.
- **QA:** Vitest 460, Playwright (wave9 + import + nav), OCR אמרטק מקומי.

## 20.12.2026 — גל 10ג (**Owner QA** · **#197 MERGED** · `401324c`)

- **P0 מע״מ:** תיקון 1800% — `normalizeVatRateToPercent` + `vatPresentation.ts`.
- **Workbench:** אקורדיון סגור, החלטות עסקיות, קישור «במסמך · עמוד», פס תחתון.
- **התאמה:** נכס/יחידה — בלי שיוך אוטומטי שגוי; סתירת שטח.
- **Pipeline:** גרסה **11** + OCR אמרטק ב-`docs/ocr-reports/`.
- **פרוד:** `index-Dg_H5mGn.js`.
- **דוח:** `docs/WAVE_10C_OWNER_QA_HE.md`.

## 20.12.2026 — גל 10ד (**חישובים + סוג פעולה** · **#199 MERGED** · `867ddd7`)

- **מנוע הסקה:** `leaseInferenceEngine.ts` + פאנל בשלב 3 — נוסחה, מקור, דגל אישור.
- **סוג פעולה בשלב 2:** `LeaseImportOperationPicker` — ללא החלפה אוטומטית של תקופה פעילה בהיסטורית.
- **התאמה:** מועמדים לנכס/יחידה + אזהרת פער שטח; שמירת החלטות בטיוטה.
- **מע״מ:** 0%/17%/18%, נטו מברוטו כשהמע״מ כלול; בדיקות רוחב `vatPresentation.test.ts`.
- **OCR ב-Git:** דוח אמרטק מצומצם/מסונן · `docs/ocr-reports/README.md` להרצה מקומית.
- **E2E:** `lease-import-10d-verification.spec.ts` · צילום אקורדיונים סגורים `docs/wave-10c-screenshots/step3-accordions-closed-1920.png`.
- **פרוד:** `index-C7Nkv5vp.js`.

## 20.12.2026 — גל 10ו (**יציבות OCR** · **#203 MERGED** · `f320fba`)

- **פורסם:** איחוד סריקות ברמת שדה (`mergeScanExtractions`), מטמון OCR + worker משותף, סיכום merge, התקדמות סריקה מדויקת יותר.
- **דוחות:** `docs/WAVE_10F_OCR_STABILITY_HE.md` · `docs/WAVE_10F_DELIVERY_REPORT_HE.md` · מטריצת QA `docs/WAVE_10F_ACCEPTANCE_FIELD_ACCURACY_HE.md`.
- **פרוד:** `index-C994iffq.js` (אימות 20.12 אחרי #203).
- **מודול ייבוא:** לא מסומן מושלם — נדרש QA אמרטek×3 + Storage P0.
- **המשך UI:** PR #204 — תפריט צד, סיכום workbench, שוכר מול איש קשר.

## 20.12.2026 — גל 10ז (**הבנת מסמכים בעברית** · `feature/wave-10g-hebrew-understanding`)

- **Parser pipeline v12:** סעיפים בעברית, אותות טקסט מול חילוץ, תיקון צדדים/מע״מ/גוש, אבחון מקומי.
- **דוח:** `docs/WAVE_10G_HEBREW_UNDERSTANDING_HE.md`.
- **ייבוא:** לא מסומן מושלם — אימות פרוד + Storage.

## 20.12.2026 — גל 10ה (**רגרסיית ייבוא P0** · **#202 MERGED**)

- **שורש:** reparse טיוטות + UI במהלך סריקה + התאמות אגרסיביות + אחוז OCR מטעה.
- **תיקון:** ארכיון סריקה, חסימת שלב 3, שדרוג pipeline לפי `extractionRichness`, התאמה מחמירה, שלבי סריקה, JSON הצמדה → עברית.
- **דוח:** `docs/WAVE_10E_REGRESSION_ROOT_CAUSE_HE.md`.

## 20.12.2026 — גל 11ב (**כותרות דפים** · **#200**)

- **BrokerWorkspaceShell:** `pageHeader` → `WorkspacePageHeader` + מסילת KPI.
- **דפים:** חוזים, נכסים מנוהלים, מרכז תחזוקה.

## 20.12.2026 — גל 11 (**Bspace** · **#198 MERGED** · `6fa5f3c`)

- **משטחים:** `surface-bspace-card`, `kpi-card-bspace`, `WorkspacePageHeader`.
- **דוח:** `docs/WAVE_11_BSPACE_SURFACE_HE.md`.
- **פרוד:** `index-DYwXpEyU.js` (יחד עם #197).

## 20.12.2026 — גל 10ב (**Workbench** · **#196 MERGED** · `9bfa4d3`)

- **ייבוא שלב 3:** `LeaseImportReviewWorkbench` — split pane, inline edit, A–D tiers, prefill קטלוג, ללא שדות ריקים בממוקד.
- **שלבים 2/4:** `LeaseImportMatchStep` / `LeaseImportConfirmStep` — סיכום, לא טופס כפול.
- **פרוד:** `index-BwqPmG1J.js` · `AiLeaseImportPage-BSznPb44.js` (אימות ממוקד + data-pane בפרוד).
- **מדדים:** `docs/wave-10b-metrics/` · לפני/אחרי `docs/wave-10b-screenshots/` (#195 worktree `1cf89fd`).
- **Parser (מקומי):** תאריך סיום ממונח תקופה; מדרגות/ערבויות/אופציות — שיפור מתמשך.
- **QA:** Vitest **470**; Playwright synthetic + workbench metrics + legacy snapshot.
- **דוח:** `docs/WAVE_10B_IMPORT_WORKBENCH_HE.md`.

## 20.12.2026 — גל 10 (**PR #195** · מוזג)

- **Pipeline:** `LEASE_EXTRACTION_PIPELINE_VERSION=10`, reparse מטקסט שמור + `mergeExtractionAfterReparse` (שומר תיקונים ידניים), `pipelineUpgradeVersion` ללא לולאה; OCR מחדש נפרד מ-parser.
- **Parser:** `cadastral_gush` / `cadastral_plots`; גוש לא ב-`rent_schedule`.
- **ייבוא UI:** שלב 2 קומפקטי; שלב 3 — מסננים, קבוצות, טבלת השוואה, PDF דביק; שלב 4 — `LeaseImportConfirmStep`.
- **תפריט:** כיווץ באייקון; עריכה בתחתית; «נכסים מנוהלים (N)» בשורה אחת.
- **QA:** Vitest 464+, Build PASS; אימות חי E2E — חשבון מורשה נדרש.
- **שורש פער מקומי↔פרוד:** `docs/PROD_VS_LOCAL_OCR_ROOT_CAUSE_HE.md`.

## 20.12.2026 — גל 9 (בפיתוח — ארכיון)

- **תפריט:** ייבוא/טיוטות תחת «חוזים» לכל נכס; הסרת לשוניות ראשיות; פעולות מהירות ב-`/broker/actions`.
- **ייבוא:** הפרדת שוכר/משכיר/מורשה חתימה; אזהרת ח.פ.; תצוגת PDF בגודל מלא; הקשר נכס/יחידה/שוכר ב-URL.
- **Parser:** חישוב דמי שכירות ממחיר למ״ר (מסומן כמחושב); תיקון תאריך תחילה בשנת שכירות ראשונה; ביטול שדה מורשה כפול.

## 20.12.2026 — גל 7–8 (פיתוח `feature/wave-7-8-business-completion`)

- **גיבוי:** `run-full-logical-backup.mjs`, `verify-backup-bundle.mjs`, היקף + מגבלות ב-`BACKUP_FULL_SCOPE_AND_LIMITATIONS_HE.md`.
- **שוכרים P0:** `local-tenant-portal-auth-uid-security.mjs`, `TENANT_PORTAL_P0_APPROVAL_HE.md`.
- **מסמכים:** `documentEvaluationMatrix` — מטריצה + מדדי OCR/Parser נפרדים.
- **ייבוא:** שיוך חוזה קטלוג → `catalogExistingLease` לנספח/אישור.
- **תחזוקה:** `/broker/maintenance` — מרכז קריאות (DEV localStorage).
- **כספים:** `RevenueForecastPanel` 3/6/12 חודשים.
- **חוזים:** `isolatedContractVersionStore` (local) + מיגרציה held קיימת.
- **התראות:** קריאות שירות באיחור; עוזר — "מה דורש תשומת ליבי".

## 20.12.2026 — Wave 6 (פיתוח / #192)
- **UI:** workspace stack, סרגל מסננים, טבלאות, דשבורד ומרכז התראות.
- **כספים:** `RevenueVariancePanel` בדוחות.
- **התראות:** dry-run `scanAllBusinessAlerts` + קישורים.
- **חוזים:** מיגרציה held `contract_versions_held` (לא בפרוד).

## 20.12.2026 — גיבוי / worktree

- גיבוי מאומת: `2026-12-18T06-33-15`. ניסיון 20.12: **401 token** — ראה `docs/BACKUP_OWNER_ACTIONS_HE.md`.
- פיתוח: `C:\Users\User\nx-product-completion` · `main` ב-worktree נפרד — `docs/WORKTREE_AND_DEV_SETUP_HE.md`.

## 20.12.2026 — Document intelligence & reliability wave (#187 MERGED)

- **PR #187** MERGED · SHA `9cbc803` — שער איכות, documentIntelligence, brand-preview מורחב, תיקון confidence בסריקה מסחרית.
- OCR מלא מקומי על PDF בעלים: PASS ~59s אחרי תיקון ולידציה; Playwright synthetic 3/3.
- חבילת אישורים: `docs/APPROVAL_PACK_OWNER_HE.md`

## 20.12.2026 — (ארכיון) לפני מיזוג

- **שורש «לא זוהו מספיק פרטים» עם טקסט תקין:** `assessExtractionQuality` דרש `monthly_rent` בלבד; חוזים מסחריים עם דמי שכירות למ״ר סווגו כחסרי פרטים. תוקן + `hasUsableReviewData` מאפשר בדיקה כשהטקסט קריא והחילוץ חלקי.
- **שרשרת מחודשת:** `documentIntelligence.ts` — נקודת כניסה אחת OCR→Parser→ולידציה→איכות; תיקון טקסט מפעיל חילוץ מחדש בלי סריקה מלאה (`saveRawText`).
- **OCR:** כשל בעמוד בודד לא מבטל עמודים אחרים (render/OCR per-page try/catch); תצוגת PDF קומפקטית בסריקה ובבדיקה.
- **התאמה:** ח.פ. עם ספרה שגויה אפשרית; שם חברה דומה (OCR).
- **PR #186** פורסם ב-`668c232`; ענף המשך: `feature/doc-intelligence-reliability`.
- מיתוג: `/brand-preview` + קבצים ב-`public/brand-alternatives/` — לא בפרוד חי.
- Storage / גיבוי / tenant RPC / `ai_lease_import_jobs` — **חסום** עד גיבוי מאומת ואישור (מיגרציות held ללא שינוי).

## 19.12.2026 — Lease Intelligence wave (#186 פורסם)

- **MERGED** PR #186 · SHA `668c232` — חילוץ צדדים/כספים, ייבוא (טיוטות, bulk מוסתר ב-UI), סריקה ללא כפילויות בסיסיות, סיידבר.
- מיתוג טקסטואלי: `docs/product/BRANDING_OPTIONS_BSPACE_HE.md`.
- Storage / גיבוי / tenant RPC — ללא שינוי SQL בפרוד; חבילת אישור קיימת.

## 19.12.2026 — Production Stabilization wave

- Baseline לפני הגל: PR #181 MERGED `3584de7` · Production `https://www.nexestate.co` · באנדל `index-witDF_OF.js`
- פורסם: PR #182 MERGED `3fcfc7d` · PR #183 MERGED `207a093` · PR #184 MERGED `937fc6f` · Production באנדל `index-N0eSKyWC.js`. ייבוא חוזה: מצבי התאוששות, חסימת שלבים ריקים, כפילות לפי checksum, חזרה, העלאה מחדש לאותה טיוטה, ושדות בדיקה מורחבים.
- אימות חי אחרי #184: HTTP 200, chunk ייבוא `AiLeaseImportPage-BkScZ7A2.js` כולל מחרוזות התאוששות ושדות בדיקה. כניסה מחוברת לאתר החי לא בוצעה בסשן זה.
- מדידת Parser על מאגר טקסט סינתטי מסומן: 48/50 שדות (96%), 0 שגויים. זה אינו OCR של סריקה מסחרית דהויה.
- Storage: הנתיב הטכני חי, אבל authenticated עדיין בלי SELECT על `broker_public_profiles` (`Dxtm`). `storage.objects` ל-`ai-lease-imports` = 0. טיוטת GRANT/DML `20261219120000` לא תוחל בעיוורון. חלופה ממוקדת: `20261219130000_storage_policy_helper_held.sql`.
- Invalid key עם שם עברי בלוגים של 18.12 הוא כשל ישן; הודעה ששוחזרה מטיוטה מקומית אינה תוצאת ניסיון חדש.
- גיבוי: dump נכשל עם `database_write` חסר בטוקן הקיים. אין הרחבת הרשאות. גיבוי מאומת אחרון: `2026-12-18T06-33-15`. אין `BACKUP_PASSPHRASE` בסשן.
- פורטל שוכרים: `tenant_ids_for_auth_user` עדיין SECURITY DEFINER לפי אימייל. חלופה מוחזקת: `20261219140000_tenant_auth_uid_only_held.sql` לפי `auth.uid()` בלבד.
- אין הכרזת OCR מסחרי, אין שמירת Storage כמושלמת, ואין שמירת טיוטות כמקור אמת בשרת עד החלת טבלת jobs.
- אין להחיל SQL רגיש בלי אישור וגיבוי.

## Baseline (2026-12-09 — Wave 1)

- **main @** `1371a2a` — **#48 MERGED** (הסתרת mock שוכרים בפרוד)
- **Production:** GitHub Deployments **success** `2026-12-09T08:50:45Z` · SHA **`1371a2a`** (`docs/PRODUCTION_VERIFY_DEC2026.md`)
- **#49:** `security/public-marketing-featured-rls` — מיגרציה Draft + **LOCAL TESTED** (`scripts/local-public-marketing-rls.mjs`) · **לא בפרוד**
- **#28:** `prep/marketing-local-integration` — **rebase על main** · integration מקומי PASS
- **Finance:** Phase A mapping done · Phase B draft SQL + Mock providers על `prep/finance-phase-b-core`
- **#21 UI:** `prep/lease-renewal-ui-rpc` @ `13c85d2` · **#37** E2E 5/5 (לא נפתח מחדש)

## Waves — סטטוס

| Wave | יעד | סטטוס | הערות |
|------|-----|--------|--------|
| **1** | #48 merge + CI, #49 local, #28 rebase | **Mostly done** | #48 deployed; #49 script pushed; #28 צריך `git push` אחרי rebase |
| **2** | #28 מוצר מלא (UI→DB, Storage, Playwright) | **In progress** | service + scripts מקומיים עוברים; דף ציבורי/E2E UI→DB בהמשך |
| **3** | הודעות + שיתוף שוכר אמיתי, #21+כספת | **Not started** | אחרי #48 אין mock בפרוד; אין עדיין טבלאות DB |
| **4** | Finance B מימוש UI+בדיקות | **Started** | SQL מקומי הוחל; UI לא |
| **5** | Finance C, מרכז אינטגרציות, matrix | **Partial** | matrix + interfaces + mock; אין UI הגדרות |

## PR / ענפים

| PR | Branch | SHA (אחרון בסבב) | בדיקות | Merged | Deployed |
|----|--------|------------------|---------|--------|----------|
| #48 | `fix/prod-hide-tenant-mock` | `1371a2a` | build, vitest 101, Playwright 7/7, Vercel | **כן** | **כן** `1371a2a` |
| #49 | `security/public-marketing-featured-rls` | (ahead of origin) | local RLS 8/8 PASS | לא | לא |
| #28 | `prep/marketing-local-integration` | rebase local | vitest service 4/4, `local-marketing-*` PASS | Draft | לא |
| Finance B | `prep/finance-phase-b-core` | pending push | vitest mock 1/1; SQL apply local | Draft | לא |

## שמונה הערות בעל המערכת

| # | נושא | סטטוס |
|---|------|--------|
| 1 | הודעות לשוכרים | Mock הוסתר בפרוד (#48); תשתית DB — Wave 3 |
| 2 | שיתוף כרטיס שוכר | PDF מקומי; קישור מאובטח — לא |
| 3 | חידוש הסכם #21 | ענף `13c85d2` — לא ממוזג |
| 4 | סיידבר מובייל | **Deployed** (#47) |
| 5 | כותרות מלאות | **Deployed** (#47) |
| 6 | מע״מ הקשר | **Deployed** (#47) |
| 7 | סוגי נכס ENUM | draft `20261209140000` — לא בפרוד |
| 8 | בניין בשיווק P0 | Frontend (#47–48); RLS #49 מקומי; מודול #28 |

## דרישות פיננסי + אינטגרציות (תמצית)

- **CRM פנימי** — מקור האמת; Monday/CRM חיצוני **לא בפיתוח**
- **Finance Phase B** — טיוטת סכימה `20261209160000_finance_phase_b_core.sql` (מקומי)
- **אינטגרציות** — `docs/INTEGRATIONS_PROVIDER_MATRIX.md` · adapters `mock_local` בלבד; ספקים אמיתיים «בקרוב»

## חסימות / נדרש מבעלים

- אישור פריסת מיגרציה **#49** ל-`ynpdtbgmbunntckqmcaf`
- אישור תשתית #34–#37, ENUM, Storage marketing
- SQL read-only לבניין בשיווק: `docs/P0_MARKETING_AUDIT_DEC2026.md`

## QA מקומי

| בדיקה | תוצאה |
|--------|--------|
| Vitest (main + #48) | 101 PASS |
| Playwright pr47 gate mobile-390 | 7 PASS |
| #49 RLS script | 8 PASS |
| #28 marketing integration | PASS |
| Finance mock provider | 1 PASS |