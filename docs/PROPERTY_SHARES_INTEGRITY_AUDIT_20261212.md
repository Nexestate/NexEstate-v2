# `property_shares` — ביקורת שלמות ואבטחה (12.12.2026)

**יעד:** `ynpdtbgmbunntckqmcaf` (Production) · **שיטה:** שאילתות קריאה בלבד (`supabase db query --read-only`) · לא שונו נתונים, אילוצים או מדיניות בפרודקשן במסגרת הביקורת.

## תקציר

- **נתונים:** 0 שורות ב-`property_shares`. אין שורות יתומות, ערכי NULL או מזהי פרופיל לא תקינים — אין מה לתקן.
- **`pending_invites`:** 2 שורות. שתיהן נוצרו על ידי בעל הנכס, אינן הזמנה עצמית, פגו ואינן ממתינות.
- **אבטחה:** נמצאו שני מסלולי הסלמת הרשאות במדיניות RLS הקיימת (P0) ודליפת PII (P1). אין עדות לניצול (0 שיתופים, 0 הזמנות חשודות). התיקון: מיגרציה `20261226100000_share_invite_policy_hardening.sql` (מדיניות בלבד, ללא שינוי נתונים).

## סכמה בפרודקשן

| עמודה | סוג | NULL | ברירת מחדל |
|-------|-----|------|-------------|
| `id` | uuid | לא | `gen_random_uuid()` |
| `property_id` | uuid | לא | — |
| `shared_with` | uuid | **כן** | — |
| `shared_by` | uuid | **כן** | — |
| `permission_level` | text | **כן** | `'view'` |
| `can_view` / `can_edit` / `can_share` | boolean | לא | true / false / false |
| `expires_at` | timestamptz | כן | — |
| `notes` | text | כן | — |
| `created_at` | timestamptz | לא | `now()` |

- **אילוצים:** PK `id`; FK `property_id → properties(id) ON DELETE CASCADE`; UNIQUE `(property_id, shared_with)`.
- **אין:** FK מ-`shared_with`/`shared_by` ל-`profiles` (קיים בסביבה המקומית), CHECK על `permission_level`, אינדקס על `shared_with` (המדיניות מסננת לפיו).
- **אינדקסים:** `property_id`, ייחודי `(property_id, shared_with)`.
- **RLS:** מופעל (לא FORCE). `authenticated` עם SELECT/INSERT/UPDATE/DELETE; `anon` ללא הרשאות.

## שלמות נתונים (Production)

| בדיקה | תוצאה |
|-------|-------|
| סה״כ שורות | 0 |
| `shared_with` / `shared_by` / `permission_level` ריקים | 0 / 0 / 0 |
| נכס לא קיים (יתום) | 0 |
| `shared_with` ללא פרופיל / ללא משתמש Auth | 0 / 0 |
| `shared_by` ללא פרופיל | 0 |
| שיתוף עצמי (`shared_with = shared_by`) | 0 |
| `shared_by` שאינו בעל/מתווך/יוצר הנכס | 0 |
| שיתוף לבעל הנכס עצמו | 0 |
| פג תוקף | 0 |
| אי-התאמה `permission_level` מול `can_edit` | 0 |

## סמנטיקת מחיקה

| אירוע | תוצאה היום | סיכון |
|-------|------------|-------|
| מחיקת נכס | השיתופים נמחקים (CASCADE) | תקין |
| מחיקת משתמש/פרופיל הנמען | השיתוף נשאר עם `shared_with` שאינו קיים | שורה יתומה; ללא גישה (אין `auth.uid()` תואם) |
| מחיקת המשתף | השיתוף נשאר; `shared_by` מצביע על פרופיל שאינו קיים | הנמען שומר גישה; מקור השיתוף אבד |
| מחיקת נכס / מזמין (`pending_invites`) | CASCADE בשני המקרים | תקין |

## ממצאי אבטחה

| חומרה | ממצא | מסלול | סטטוס |
|-------|-------|-------|-------|
| **P0** | שיתוף מזויף | המדיניות «Sharers can manage shares» (`FOR ALL USING (shared_by = auth.uid() OR owns_property(...))`, ללא `WITH CHECK`) אפשרה לכל משתמש מחובר להוסיף שיתוף של נכס זר לעצמו. `has_property_share()` מעניקה אז SELECT ו-UPDATE על הנכס ו-ALL על `property_units` שלו | תוקן במיגרציה |
| **P0** | הזמנה עצמית לנכס זר | «Inviters manage pending invites» (`USING (invited_by = auth.uid() OR is_broker_staff())`, ללא `WITH CHECK`) אפשרה הזמנה לנכס זר לכתובת המייל של התוקף. `claim_my_pending_invites()` (SECURITY DEFINER) יצרה שיתוף ברמת `admin`. אומת מקומית: `claimed: 1`, שיתוף `admin` לקונה. **העלאת התפקיד** ל-`intended_role = 'owner'` נחסמה בפועל על ידי הטריגר הקיים `profiles_prevent_role_self_escalation` (התפקיד נשאר `buyer`) | תוקן במיגרציה |
| **P1** | חשיפת PII | `is_broker_staff()` במדיניות ההזמנות אפשרה לכל מתווך לקרוא ולערוך את כל ההזמנות במערכת (כתובות מייל של מוזמנים) | תוקן במיגרציה |
| P1 | חשיפת פרופיל באמצעות שיתוף מזויף | המדיניות «Share participants can view related profiles» על `profiles` סומכת על `property_shares`. עם שיתוף מזויף היה אפשר לקרוא פרופיל של כל משתמש | נסגר בעקיפין (אי אפשר עוד לזייף שיתוף) |
| **P0** | תביעת הזמנה של אחר באמצעות שינוי מייל בפרופיל | `claim_my_pending_invites()` השוותה ל-`profiles.email`, שהמשתמש רשאי לעדכן. משתמש יכול היה לשנות את המייל שלו לכתובת של הזמנה ממתינה ולקבל את השיתוף (נמצא בסקירה בלתי תלויה; קדם למיגרציה) | תוקן במיגרציה |
| P1 | הבעלים לא רואה ולא מבטל שיתופים שיצר נמען `admin` | המדיניות הישנה `FOR ALL` כיסתה גם SELECT; פיצולה הותיר רק «Share participants can view». UPDATE/DELETE החזירו 0 שורות בלי שגיאה | תוקן במיגרציה |
| P1 | הזמנה שנשלחה על ידי נמען `admin` נתבעת גם אחרי ביטול השיתוף שלו | התביעה לא בדקה שהמזמין עדיין שולט בנכס | תוקן במיגרציה |
| P2 | UPDATE יכול לשנות עמודות זהות (`shared_by`, `shared_with`, `invited_by`, `email`) | `WITH CHECK` לא משווה ערך ישן לחדש | תוקן במיגרציה (הרשאות עמודה) |
| **P1** | בעל שיתוף `edit` יכול להחליף `broker_id`/`owner_id` של הנכס ולהפוך לבעלים | «Brokers and owners can update properties» ללא `WITH CHECK`; `has_property_share(id,'edit')` מספיקה גם לשורה החדשה | **פתוח — PR נפרד** (דורש בדיקת זרימות העברת בעלות) |
| **P1** | `notify-share` שולחת מייל ממותג לכל כתובת | הפונקציה משתמשת ב-service role, סומכת על `body.sharedByUserId` ולא קוראת ל-`notifyShareAuthorize.ts`; `verify_jwt` מקבל גם מפתח anon. המייל כולל כתובת ועיר של כל נכס | **פתוח — PR נפרד** (פריסת Edge Function) |
| P3 | `can_view_property` / `can_manage_property` מפנות לעמודה `shared_with_user_id` שאינה קיימת | אין להן שימוש במדיניות, בפונקציות או בקוד | **פתוח — המלצה:** להסיר |

### התיקון (`20261226100000_share_invite_policy_hardening.sql`)

- פונקציה `can_share_property(property_id)`: בעל/מתווך הנכס או בעל שיתוף `admin` בתוקף. נשענת על `user_can_share_property(user, property)` הפנימית (ללא הרשאת הרצה ל-API).
- `property_shares`:
  - SELECT (חדש): הבעלים רואה את כל השיתופים של הנכס; משתתפים כמו קודם.
  - INSERT: `shared_by = auth.uid()`, נמען קיים ושונה מהמשתף, ו-`can_share_property`.
  - UPDATE: הבעלים על כל שיתוף; נמען `admin` רק על שיתופים שהוא יצר; לא על השורה של המשתמש עצמו. עמודות ניתנות לעדכון: `permission_level`, `expires_at`, `notes`, `can_view`, `can_edit`, `can_share` בלבד.
  - DELETE: הבעלים, המשתף, או הנמען (עזיבה).
- `pending_invites`:
  - SELECT / DELETE: המזמין או הבעלים.
  - INSERT: `can_share_property`; לא לכתובת המייל של המזמין; אין תפקיד `admin`/`superadmin`; תפקיד שאינו `buyer` רק מצוות מתווכים.
  - UPDATE: עמודות `status`, `permission_level`, `intended_role`, `expires_at` בלבד. ביטול מותר גם למזמין שאיבד שליטה; כל שינוי אחר דורש `can_share_property`.
- תביעה: פונקציה פנימית אחת `claim_invites_for_user` (ללא הרשאת הרצה ל-API), לפי המייל המאומת ב-`auth.users`, רק הזמנות שהמזמין שלהן עדיין שולט בנכס, ולא הזמנות שהמשתמש שלח לעצמו. שיתוף קיים לא משתנה (`ON CONFLICT DO NOTHING`), כך שהזמנה לא דורסת שיתוף של אחר. נקראת משלושה מקומות:
  - טריגר יצירת פרופיל (כשהמייל כבר מאומת, למשל Google).
  - טריגר חדש `on_auth_user_email_confirmed` על `auth.users`: Auth מסמן `email_confirmed_at` בעדכון נפרד אחרי יצירת המשתמש, ולכן התביעה בהרשמה מתבצעת כאן. הטריגר גם מסנכרן את `profiles.email` למייל המאומת.
  - `claim_my_pending_invites()` בהתחברות.
- **קיים מלפני ה-PR (פתוח):** העלאת תפקיד לפי `intended_role` בהזמנה לא מתבצעת בפועל, כי `profiles_prevent_role_self_escalation` מחזיר את התפקיד כשאין משתמש אדמין בהקשר. השיתוף נוצר; התפקיד נשאר. דורש החלטת מוצר לפני שינוי.
- טריגר `profiles_prevent_email_self_change`: משתמש (שאינו אדמין) לא משנה את `profiles.email`.
- הרשאות `anon` על שתי הטבלאות הוסרו. מדיניות האדמין ללא שינוי.
- **לפני התיקון (מקומית):** שיתוף מזויף, הזמנה עצמית, שינוי עמודות זהות בהזמנה ותביעה לפי מייל מזויף הצליחו; הבדיקה נכשלה בכל אחד מהמסלולים כשהוחזרו המדיניות והפונקציות הקודמות.
- **בדיקה:** `e2e-localdb/property-share-forgery.spec.ts` — 8/8 (16/16 ב-`--repeat-each=2`) אחרי המיגרציה; בדיקות «הזמנה לא דורסת שיתוף» ו«הרשמה עם מייל מוזמן» נכשלות על הגרסה הקודמת:
  - מסלולי התקיפה נכשלים: שיתוף מזויף, עדכון יחידה, הזמנה עצמית, תביעה והעלאת תפקיד, קריאה ועריכה של הזמנות של אחרים, שינוי מייל בפרופיל ותביעה, שינוי `shared_by`, תביעת הזמנה של נמען שבוטל.
  - הזרימות הלגיטימיות עובדות: שיתוף והזמנה על ידי הבעלים, הבעלים רואה ומשנה שיתוף חוזר, שינוי רמה, שיתוף חוזר ברמת `admin`, עזיבה, ביטול הזמנה.

## המלצות לאילוצים (לא יושמו)

הטבלה ריקה בפרודקשן, ולכן כל האילוצים להלן יעברו ללא תיקון נתונים. מומלץ ליישם במיגרציה נפרדת לאחר אישור.

1. `shared_with` NOT NULL + `FOREIGN KEY (shared_with) REFERENCES profiles(id) ON DELETE CASCADE` — שיתוף לנמען שנמחק אינו בעל משמעות.
2. `shared_by` → `profiles(id) ON DELETE SET NULL` — שומר את השיתוף ומסמן שהמקור נמחק.
3. `permission_level` NOT NULL + `CHECK (permission_level IN ('view','edit','admin'))`.
4. `CHECK (shared_with <> shared_by)`.
5. אינדקס על `shared_with` (מדיניות SELECT ו-`has_property_share`).
6. `can_view` / `can_edit` / `can_share`: מקור אמת אחד. היום `permission_level` קובע את הגישה; העמודות הבוליאניות אינן בשימוש בבדיקת ההרשאה. להסיר או לגזור מ-`permission_level`.
7. P2: טריגר `BEFORE UPDATE` על `properties` שחוסם שינוי `broker_id`/`owner_id`/`created_by` למי שאינו הבעלים הנוכחי או אדמין. דורש בדיקה של זרימות העברת בעלות קיימות.
8. P3: הסרת `can_view_property` / `can_manage_property` או יישורן ל-`shared_with`.
