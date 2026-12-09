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

## Hotfix (ענף `fix/p0-marketing-mobile-vat`)

- אישור מפורש לפני פרסום; אישור נוסף לבניין רב-יחידתי.
- הסרה מהשיווק מהממשק.
- `sanitizeManagedPropertyUpdate` בעריכת נכס.
- טופס נכס מנוהל — בלי `featured`/סטטוס שיווק; הסבר נראות.
- חיפוש ציבורי — `featured = true` + נראות ציבורית.