# Admin Property Management — Inventory & אפיון

**סטטוס:** Discovery · **לא לממש הרשאות גורפות לנכסים עסקיים רק בגלל Admin**  
**קיים:** `src/pages/admin/PropertiesPage.tsx` · `SharesPage.tsx` · `property_shares` · invites

## Inventory
| יכולת | מצב |
|--------|------|
| רשימת נכסים באדמין | קיים (בסיסי) |
| שיתופי נכסים | קיים |
| Drill-down לפרטי נכס לתמיכה | חסר / חלקי |
| הפרדת Platform Admin vs Business Owner | Owner Principal = מערכת; אין שיוך עסקי אוטומטי |
| Audit לפעולות אדמין על נכס | חלקי (E audit שונה) |

## עקרונות הרשאה
- Admin פלטפורמה: צפייה לתמיכה לפי policy מפורשת (opt-in), לא בעלות.
- עריכה/שיתוף עסקי: רק עם `property_shares` / תפקיד עסקי.
- שיוך בעלים ראשי לנכס: רק באישור מפורש (לא אוטומטי).

## היקף שלב 1 (אפיון → FE read-only)
1. כניסה מ־`/admin/properties` לכרטיס נכס לקריאה.  
2. הצגת יחידות/חוזים/סטטוס ללא כתיבה.  
3. קישור ל־shares הקיים.  
4. Audit `admin_property_view` (אופציונלי).  

## קבלה
- [ ] Spec הרשאות + RLS implications  
- [ ] אין grant-all ל־admin  
- [ ] Preview FE בענף נפרד  

## תלויות
Sprint E Owner Principal · property_shares · לא תלוי ב־C1 send.
