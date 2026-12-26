# PR #243 — מסלול פרסום והפעלה לבעלים

היעד הוא Supabase ‏`ynpdtbgmbunntckqmcaf`, פרויקט Vercel ‏`nexestate_v2` והאתר `https://www.nexestate.co`. כל שינוי בסביבת היעד דורש אישור נפרד. לפי דיווח הבעלים הושלמו Stage 2+3+3b, בידוד מסמכים 6/6 והגנת הרשמה. אין להריץ אותם שוב. ספירות הייחוס 29 חוזים, 31 שוכרים, 30 יחידות. שער השמירה כבוי, וכך גם כתיבת הכרטסת. אין להזין מידע אמיתי לצורך בדיקה.

## מסלול אתר מוקדם

המסלול המומלץ לפרסום ראשון הוא ענף נפרד על בסיס `main` ב־`107784a`. בדקנו עותק מקומי של הבסיס עם הקבצים הבאים בלבד. TypeScript ו־Vite עברו. נבדקו חיפוש מהבית, בחירת מאפיין ורענון ברוחבים 360, 390 ו־430. אין תלות בחבילת החתימה או ב־Persist. נדרש Preview של הענף המצומצם לפני אישור פרסום.

1. צרו ענף חדש מ־main בעותק נפרד. אם הבסיס השתנה, בדקו מחדש תלויות והבדלים.
2. קחו את גרסאות הקבצים מהקומיט הסופי של PR #243 בלבד. אין לבצע cherry-pick של הקומיט המעורב ef75ab1 בשלמותו. פקודה לדוגמה ב־PowerShell אחרי קביעת `$releaseSha` לקומיט שנבדק.

```powershell
git restore --source=$releaseSha -- index.html src/App.tsx src/components/landing/AnimatedSearchInput.tsx src/components/landing/LandingSections.tsx src/components/market/MarketingAdvancedFilters.tsx src/lib/hebrewListingQueryParser.ts src/lib/hebrewListingQueryParser.test.ts src/lib/marketSearchUrl.ts src/lib/marketSearchUrl.test.ts src/lib/marketingListingSearch.ts src/lib/services/brokerPublicProfileService.ts src/lib/services/publicMarketingService.ts src/pages/landing/LandingPage.tsx src/pages/market/MarketPage.tsx src/pages/market/MarketPageLive.tsx src/pages/market/PublicMarketingListingPage.tsx
```

3. בדקו diff ו־CI, פתחו PR נפרד והמתינו ל־Preview. אם רוצים לכלול הרשמה וניווט לפי תפקיד, הוסיפו רק אחרי בדיקה נפרדת את `src/components/auth/RoleSelector.tsx`, `src/pages/auth/RegisterPage.tsx`, `src/lib/roles.ts` ו־`src/data/solutionAudiences.ts`. בידוד המסמכים והגנת ההרשמה כבר פעילים. ודאו שהזמנת שותף נשארת תלויה באימות מייל ובשיתוף נכס.
4. ב־Preview בדקו את כותרת הבית בעברית ובאנגלית, חיפוש לפי סוג, עיר, אזור, שכונה, חדרים, מחיר ומאפיינים, רענון וחזרה בדפדפן. השתמשו במודעות ציבוריות קיימות לקריאה בלבד. ודאו שמחיר למ״ר מופיע רק עם שטח ומחיר תקינים, שהמפרסם מוצג רק לפי נתונים ציבוריים ושמודעות דומות אינן כוללות את המודעה הנוכחית. בדקו את תצוגת יצירת הקשר ללא שליחה. אם אין חיבור תקין או מופיעים נתוני דוגמה, עצרו.
5. לאחר אישור מיזוג ואישור פרסום נפרדים, ודאו ב־Vercel את יעד הפרויקט, כתובת Supabase ומפתח הלקוח הציבורי. השאירו את דגלי הכתיבה כבויים. בדקו מראש אם המיזוג מפעיל פרסום אוטומטי. באתר החי חזרו על בדיקות קריאה בלבד. בשגיאה החזירו את גרסת Vercel הקודמת באישור. לאחר המיזוג בדקו מחדש את diff של #243 מול main כדי למנוע כפילות.

## A — חתימה

ה־CSV מאשר שבעה סטטוסים, RLS, דלי חסר, אפס אובייקטים, חתימה אחת ללא pdf_url, אפס קישורים לא חתומים עם pdf_url. ארבעת גופי ה־RPC הושוו לייצוא הקודם. ב־PostgreSQL 17 מבודד שוחזרו העמודות, ברירות המחדל, האילוצים והמדיניות הרלוונטית. בדיקות החלה, אימות, שחזור והחלה חוזרת עברו. בדיקת Rollback עם דלי עצרה כצפוי. לא בוצעה החלה חיה.

1. הריצו [חבילת קריאה מרוכזת אחת](sql/signing-owner-readonly-bundle.sql) או בנפרד [בדיקת הרשאות Edge](sql/signing-edge-access-readonly.sql). שדה `link_access` בייצוא התלויות הוא אגרגט: SELECT+INSERT+UPDATE יחד; `false` ל־service_role אינו מחליף את `links_read` ו־`links_update`. בדקו בנפרד public_usage, links_read, links_update, property_lookup, profile_lookup ו־storage_access. דרוש true בכל אלה. INSERT לטבלת החתימות אינו נדרש. עצרו אם יש הרשאות חלקיות או חסרות מחוץ לטבלת החתימות. בדקו גם ש־pgcrypto מותקן בסכמת extensions. חבילת ההחלה עוצרת אם אינו שם.
2. באישור בעלים לחתימה בלבד, הריצו [Apply](sql/signing-security-apply.sql) בשלמותו. צפוי guards_ok=true, bucket_ready=false, legacy_denied=true. השמות pending, sent ו־opened מאפשרים חתימה בתוקף בלבד. declined, revoked, expired, טיוטה וחתימה חוזרת חסומים. ההחלה שוללת גישה ציבורית ל־RPC המלא וליצירת קישור. עצרו בכל סטייה. אם הטרנזקציה נכשלה לפני COMMIT, אין להפעיל Rollback.
3. אחרי security apply, אם links_read או links_update או property_lookup או profile_lookup false (כמו בפרודקשן 2026-12-26), הריצו באישור נפרד את [מענקי service_role המינימליים](sql/signing-edge-service-grants-apply.sql) (preflight → apply → verify). אין להשתמש ב־`signing-edge-access-apply.sql` הישן. אם רק INSERT חסר — דלגו. grants ברמת עמודה על signing_links — עצרו לבחינה ידנית.
4. במקרה חירום לפני יצירת הדלי, החזרת מענק Edge [Rollback](sql/signing-edge-access-rollback.sql) מותרת רק אם הוחל בשלב הקודם. [Rollback חתימה](sql/signing-security-rollback.sql) משחזר את ההרשאות הרחבות ולכן דורש אישור חירום מפורש. אחרי יצירת הדלי השאירו את ההגנות פעילות.

## B — דלי

באישור נפרד צרו דרך Storage → New bucket את `signed-contracts` כפרטי בלבד, MIME יחיד `application/pdf`, גודל מרבי 10 MiB שהם 10485760 בתים. [Verify](sql/signed-contracts-verify.sql) חייב להחזיר שלושה ערכי true. עצרו אם אחד מהם false.

## C — Edge

אישור פרסום נפרד. ודאו זמינות `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` ו־`APP_URL` עם כתובת האתר המאושרת, בלי להעתיק סודות. `LOCAL_SUPABASE_API_PORT` שייך רק לבדיקה המקומית. אין להכניס מפתח שירות ללקוח.

פרסמו באותו חלון את generate-agreement-pdf, send-signed-copy, send-signing-link עם JWT נדרש, ואז get-signing-link ו־complete-signing עם אימות אסימון ההסכם בפונקציה ו־verify_jwt=false. בדקו שהפונקציות המוגנות דוחות אורח, ושהקישור הציבורי חושף רק מידע מותר. אחזור PDF בנתיב קנוני וקישור ל־300 שניות. שמירת חתימה דרך RPC חלופי אינה יוצרת PDF. במקרה תקלה עצרו פרסום לקוח והחזירו רק גרסת Edge תואמת להגנות. אין להרחיב הרשאות כדי להחזיר שירות.

## D — לקוח ופעולות עסקיות

לאחר אישור המיזוג והפרסום של הלקוח המלא בדקו ב־Preview ובאתר את המסכים, הרשאות ותצוגת מידע חסר. אין לשלוח הודעות, לחתום או לשנות נתון עסקי במהלך בדיקת הקריאה. בדיקת מסירת דוא״ל אמיתית מחייבת אישור וכתובת מבוקרת. שחזור ה־PDF ההיסטורי דורש אישור נפרד. רק לאחר [בדיקת התאמה](sql/signing-recovery-check.sql) שכל שדותיה true, הבעלים רשאי להפיק עותק פעם אחת ללא דריסה. אין להחליף את החתימה המקורית.

1. [Stage 4](STAGE4_PERSIST_HE.md) לאחר סגירת החסימות. [Preflight](sql/stage4-persist-preflight.sql) חייב להתאים בכל שורה. באישור כתיבה נפרד הפעילו [שער שרת](sql/stage4-persist-enable-server-gate.sql) ואמתו true. לאחר אישור Vercel הפעילו `VITE_ENABLE_AI_LEASE_PERSIST=true` ב־Production בלבד ופרסמו. אם הפרסום נכשל, [כיבוי השרת](sql/stage4-persist-disable-server-gate.sql) קודם, אחריו החזרת דגל וגרסה. כיבוי אינו מבטל נתונים. פתיחת מסכים יכולה להפעיל חוזים עתידיים שהגיע זמנם. אין להפעיל תזמון נוסף.
2. הוצאות וחשבוניות באישור עצמאי. הריצו [חבילה מאוחדת](sql/unified-expenses-invoice-apply-verify-record.sql) לפני הייבוא הראשון, כל תשע השורות חייבות להיות ok=true, אפס הוצאות ודלי פרטי. שמרו מקור במפורש ואשרו סכום כולל ומע״מ. הוצאה נרשמת בסכום נטו. מניעת כפילות לפי נתיב מקור וקישור יחידה לנכס מוגנים ב־SQL. אם הספירות השתנו, עצרו. כתיבת הכרטסת נשארת כבויה.
3. [חוזה ראשון](FIRST_REAL_LEASE_IMPORT_HE.md) בידי הבעלים בלבד. בדקו מסמך, נכס, יחידה, שוכר, תקופה וחפיפה. ודאו שההשפעה הצפויה מוצגת ושמרו פעם אחת. בדקו היסטוריה ומזהה פעולה לפני ניסיון חוזר. שינוי שוכר וחוזה ידני מתבצע בכמה קריאות, ולכן במקרה שגיאה יש לרענן ולבדוק מה נשמר. תיקון הייבוא משתמש ב־RPC ובאישור נפרד.
