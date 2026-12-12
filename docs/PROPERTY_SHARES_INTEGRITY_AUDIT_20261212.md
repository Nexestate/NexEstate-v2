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
| P2 | בעל שיתוף `edit` יכול להחליף `broker_id`/`owner_id` של הנכס | «Brokers and owners can update properties» ללא `WITH CHECK`; `has_property_share(id,'edit')` מספיקה גם לשורה החדשה | **פתוח — המלצה** |
| P3 | `can_view_property` / `can_manage_property` מפנות לעמודה `shared_with_user_id` שאינה קיימת | אין להן שימוש במדיניות, בפונקציות או בקוד | **פתוח — המלצה:** להסיר |

### התיקון (`20261226100000_share_invite_policy_hardening.sql`)

- פונקציה `can_share_property(property_id)`: בעל/מתווך הנכס או בעל שיתוף ברמת `admin`.
- `property_shares`:
  - INSERT: `shared_by = auth.uid()`, נמען קיים ושונה מהמשתף, ו-`can_share_property`.
  - UPDATE: `can_share_property`, ולא על השורה של המשתמש עצמו (אין העלאת רמה עצמית).
  - DELETE: מי שרשאי לשתף, המשתף, או הנמען (עזיבה).
- `pending_invites`:
  - SELECT / DELETE: המזמין או מי שרשאי לשתף את הנכס.
  - INSERT / UPDATE: `can_share_property`; לא לכתובת המייל של המזמין; אין תפקיד `admin`/`superadmin`; תפקיד שאינו `buyer` רק מצוות מתווכים.
- מדיניות האדמין ללא שינוי. ההרשאה הוגבלה מ-`public` ל-`authenticated`.
- **לפני התיקון (מקומית):** שיתוף מזויף והזמנה עצמית הצליחו; הבדיקה נכשלה בשני המסלולים.
- **בדיקה:** `e2e-localdb/property-share-forgery.spec.ts` — 10/10 (`--repeat-each=2`) אחרי המיגרציה:
  - מסלולי התקיפה נכשלים: שיתוף מזויף, עדכון יחידה, הזמנה עצמית, תביעה והעלאת תפקיד, קריאה ועריכה של הזמנות של אחרים.
  - הזרימות הלגיטימיות עובדות: שיתוף והזמנה על ידי הבעלים, שינוי רמה, שיתוף חוזר ברמת `admin`, עזיבה.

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
