# Draft — קישור מודעת שיווק ליחידה

**עדכון (PR #28 branch):** סכימה מורחבת — `lifecycle_status`, מחיר שיווקי נפרד, תמונות, מניעת כפילות `one_published_per_unit`, טיוטת RLS. Frontend QA משתמש ב-`UnitListingDraftModal` + localStorage עד אישור מיגרציה. (לא לפרוד)

## מטרה

פרסום יחידה פנויה מנכס מנוהל **בלי** שכפול רשומת `properties`.

## הצעת סכימה (טיוטה)

```sql
-- DO NOT APPLY TO PRODUCTION without explicit approval

CREATE TABLE marketing_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id),
  unit_id uuid REFERENCES property_units(id),
  listing_type text NOT NULL CHECK (listing_type IN ('sale', 'rent')),
  title text NOT NULL,
  price numeric,
  visibility text DEFAULT 'draft',
  published_at timestamptz,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX marketing_listings_property_id ON marketing_listings(property_id);
CREATE INDEX marketing_listings_unit_id ON marketing_listings(unit_id);
```

## זרימה עסקית

1. מנכס מנוהל → יחידה פנויה → "פרסום להשכרה".
2. יצירת `marketing_listings` עם `unit_id`.
3. תצוגה ב"נכסים לשיווק" מסננת `marketing_listings` (לא כל `properties`).
4. שכבת שירות: `src/lib/services/marketingListingsService.ts` (טיוטה, `VITE_ENABLE_MARKETING_LISTINGS_DB` + מיגרציה).
5. RLS טיוטה: `supabase/migrations/DRAFT_20261208120000_marketing_listings_rls.sql` — יש לבדוק בפרויקט מבודד לפני prod.
4. לידים מקושרים ל-`listing_id` (הרחבה עתידית ל-`leads`).

## מיגרציה

PR נפרד Draft בלבד; PR #21 נשאר RPC חוזים.