# P0 — בניין מנוהל ב«נכסים לשיווק» (דצמבר 2026)

## ממצא (קוד + מנגנון קיים בפרוד לפני hotfix)

| מושג | התנהגות לפני התיקון |
|------|---------------------|
| **נכסים לשיווק** (פנימי) | `filterMarketingListings` — `featured === true` ו-`status` ∈ `for_sale` / `for_rent` |
| **פרסום מהיר** | `PropertyMarketingCard` קרא `updateProperty({ featured: true, status })` על **כל הנכס** |
| **חיפוש ציבורי** | `buyerSearchService` — `visibility IN (public, auction)` **ללא** דרישת `featured` → חשיפה אפשרית בטעות |

**הבחנה:** רשימת השיווק הפנימית ≠ מודעה ציבורית מלאה, אך בעלים ראה את **כל הבניין** ב«נכסים לשיווק» — זה תואם לחיצה על «פרסום לשיווק» או ל-`featured`+סטטוס השכרה בטופס.

**בדיקת פרוד (DB):** MCP Supabase לא זמין בסבב זה — לא בוצע SQL read על `ynpdtbgmbunntckqmcaf`. לא בוצע שינוי נתונים.

## הסרה בטוחה (ללא DB)

1. בכרטיס **שיווק ופרסום** בנכס → **הסרה מהשיווק** (`featured: false`, `visibility: private`).
2. אחרי פריסת hotfix — עריכת נכס מנוהל לא מפרסמת מחדש.

## הוראות לבעל המערכת — הסרת בניין מ«שיווק» (ללא מחיקת ניהול)

1. התחברו לדשבורד → **נכסים מנוהלים** → בחרו את הבניין.
2. בלשונית **סקירה** (או אזור «שיווק ופרסום») → **הסרה מהשיווק**.
3. ודאו שהמודעה נעלמה מ-**נכסים לשיווק** (`/broker/marketing-listings`).
4. אימות ציבורי (ללא MCP): חיפוש באתר הציבורי/קונים; גישה ישירה לפי מזהה נכס — עדיין אפשרית בפרוד אם RLS ישן (`visibility=public` בלבד). טיוטת תיקון: `supabase/draft/sql/20261209120000_public_properties_featured_rls.sql`.

### שאילתת READ-ONLY (Supabase SQL Editor)

```sql
select id, title, featured, visibility, status, updated_at
from properties
where id = '<PROPERTY_UUID>'::uuid;
```

מודעה פעילה פנימית: `featured = true` ו-`status` ב-`for_rent`/`for_sale`. אחרי הסרה: `featured = false`, `visibility = private`.

### מודעות לגיטימיות ישנות (ללא featured)

חיפוש קונים מציג רק שורות עם `featured=true` (לאחר #47). אם יש מודעות ישנות לגיטימיות — אישור בעלים ל-`update properties set featured = true where ...` נקודתי, או פרסום מחדש דרך הממשק.

## Hotfix (PR #47)

- אישור מפורש לפני פרסום; אישור נוסף לבניין רב-יחידתי.
- הסרה מהשיווק מהממשק.
- `sanitizeManagedPropertyUpdate` בעריכת נכס.
- טופס נכס מנוהל — בלי `featured`/סטטוס שיווק; הסבר נראות.
- חיפוש ציבורי — `featured = true` + נראות ציבורית.