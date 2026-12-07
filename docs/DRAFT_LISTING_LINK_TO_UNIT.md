# Draft — קישור מודעת שיווק ליחידה (לא לפרוד)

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
4. לידים מקושרים ל-`listing_id` (הרחבה עתידית ל-`leads`).

## מיגרציה

PR נפרד Draft בלבד; PR #21 נשאר RPC חוזים.