# Data audit — read-only SQL (production)

**Project ref:** `ynpdtbgmbunntckqmcaf` · **אין להריץ UPDATE/DELETE** ללא אישור מפורש.

הרצה: Supabase Dashboard → SQL Editor (או `psql` read-only) כבעלים.

## 1. כפילויות נכסים (אותו כתובת/שם)

```sql
SELECT broker_id, lower(trim(title)) AS title_key, city, count(*) AS cnt, array_agg(id) AS ids
FROM properties
GROUP BY broker_id, lower(trim(title)), city
HAVING count(*) > 1
ORDER BY cnt DESC;
```

## 2. נכסים שמופיעים גם ב"שיווק" לפי לוגיקת UI (סטטוס + נראות)

```sql
SELECT id, title, city, status, visibility, broker_id, created_at
FROM properties
WHERE status IN ('for_sale', 'for_rent')
ORDER BY visibility, title;
```

```sql
-- כוונת שיווק מפורשת (תואם אפליקציה אחרי PR #27)
SELECT id, title, status, visibility
FROM properties
WHERE status IN ('for_sale', 'for_rent')
  AND visibility IN ('public', 'off_market');
```

```sql
-- מנוהלים עם סטטוס שיווק אך ללא כוונה (visibility private)
SELECT id, title, status, visibility
FROM properties
WHERE status IN ('for_sale', 'for_rent')
  AND coalesce(visibility, 'private') = 'private';
```

## 3. כפילויות שוכרים (שם + טלפון)

```sql
SELECT lower(trim(full_name)) AS name_key, phone, count(*) AS cnt, array_agg(id) AS tenant_ids
FROM tenants
WHERE phone IS NOT NULL AND phone <> ''
GROUP BY lower(trim(full_name)), phone
HAVING count(*) > 1;
```

## 4. קשרים נכס → יחידות → שוכרים → חוזים

```sql
SELECT p.id AS property_id, p.title,
       count(DISTINCT u.id) AS units,
       count(DISTINCT t.id) AS tenants,
       count(DISTINCT l.id) FILTER (WHERE l.is_active IS NOT FALSE) AS active_leases
FROM properties p
LEFT JOIN property_units u ON u.property_id = p.id
LEFT JOIN tenants t ON t.property_id = p.id
LEFT JOIN leases l ON l.property_id = p.id
GROUP BY p.id, p.title
ORDER BY p.title;
```

## 5. חוזים פעילים / עתידיים / היסטוריים

```sql
SELECT
  CASE
    WHEN is_active IS NOT TRUE THEN 'ended'
    WHEN start_date > current_date THEN 'future'
    ELSE 'active'
  END AS bucket,
  count(*) AS cnt
FROM leases
GROUP BY 1;
```

## 6. שיתופי נכסים (partner/manager)

```sql
SELECT ps.property_id, p.title, ps.shared_with, ps.permission_level
FROM property_shares ps
JOIN properties p ON p.id = ps.property_id
ORDER BY p.title;
```

## פעולות נדרשות מהבעלים

1. הריץ שאילתות 2–3 עבור נכסים כמו "בניין שקטל" — אשר אם מדובר ב-`id` יחיד.
2. שתף תוצאות (ללא PII רגיש) לצוות הפיתוח לפני כל תיקון נתונים.
3. אל תשנה `status`/`visibility` בפרוד עד אישור מדיניות שיווק.