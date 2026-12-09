# אישור פריסה — RLS חשיפה ציבורית properties (#47 follow-up)

**Target:** Supabase `ynpdtbgmbunntckqmcaf` · **Repo:** Nexestate/NexEstate-v2  
**מיגרציה:** `supabase/migrations/20261209130000_public_properties_featured_rls.sql`

## מה משתנה

מחליף מדיניות `"Anyone can view public properties"` (רק `visibility`) במדיניות שדורשת גם:

- `featured IS TRUE`
- `status IN ('for_sale', 'for_rent')`

**לא משנה:** מדיניות שיתוף (`has_property_share`), בעלים/מנהלים, אדמין.

## השפעות

| תרחיש | לפני | אחרי |
|--------|------|------|
| גישת anon ל-UUID עם `visibility=public` בלי `featured` | **מותר** | **חסום** |
| מודעה מפורסמת במכוון (`featured` + סטטוס שיווק) | מותר | מותר |
| מכירות פומביות (`auctions` table) | לא דרך policy זו | ללא שינוי |
| שיתוף מורשה לנכס `private` | דרך `property_shares` | ללא שינוי |

## מה לא לעשות

- **אין** `UPDATE` גורף של `featured=true` על נכסים קיימים.
- מודעות legacy לגיטימיות: פרסום מחדש בממשק או עדכון נקודתי **באישור** בעלים.

## Preflight (בעל מערכת)

1. גיבוי / PITR זמין  
2. שאילתות read-only בסעיף `docs/P0_MARKETING_AUDIT_DEC2026.md`  
3. מיגרציה בודדת; אין `db push` גורף  

## GO / NO-GO

- [ ] אישור בעלים  
- [ ] בדיקת anon לאחר פריסה  
- [ ] רגרסיה שיתופים ואדמין  