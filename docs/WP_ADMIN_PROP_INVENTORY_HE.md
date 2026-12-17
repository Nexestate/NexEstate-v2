# WP-ADMIN-PROP — מלאי יכולות נכסים (אדמין / בעלים / ברוקר)

**ענף:** `feature/admin-property-drilldown`  
**תאריך:** 17.12.2026  
**יעד מוצר:** NexEstate בלבד (`ynpdtbgmbunntckqmcaf`)

מסמך זה משלים את שורת ה־Inventory ב־`docs/MASTER_DEVELOPMENT_PROGRAM_HE.md` — לא מחליף בדיקות Production.

---

## 1. לוח בקרה אדמין (`/admin`)

| יכולת | מצב | מיקום בקוד | פער |
|--------|------|------------|-----|
| סטטיסטיקות פלטפורמה | חלקי | `src/pages/admin/Home.tsx`, `adminStatsService` | חלק מה־KPI מסומנים TODO |
| ניהול משתמשים | חזק | `UsersPage`, Edge `admin-manage-user` | UX Polish (WP-ADMIN-UX) |
| פניות ותמיכה | חזק | `SupportPage`, C1 tables/RPC | UAT שליחת מייל |
| נכסים — רשימה | בסיסי | `PropertiesPage` — טבלה ללא drill-down עד הענף הנוכחי | drill-down מלא בפיתוח |
| שיתופי נכסים | חזק | `SharesPage`, `adminSharesService` | אין קישור הדדי מנכס בודד (נוסף ב־drill-down) |
| אישורים (ממתינים/מאושרים/נדחויים) | בסיסי | `PendingPage`, `ApprovedPage`, `RejectedPage` | לא משולב ב־drill-down |
| ייבוא עסקאות | בסיסי | `ImportPage`, `admin-import-deals` | לא קשור לניהול נכס מנוהל |
| התראות | Placeholder | `admin/PlaceholderPage` notifications | WP-D |

**הפרדת תפקידים:** `/admin/*` מוגבל ל־`admin` / `superadmin` ב־`ProtectedRoute`. Owner Principal הוא דגל חשבון — לא פותח `/admin` לברוקר/בעלים עסקי.

---

## 2. לוח בקרה ברוקר / בעלים עסקי (`/broker`)

אין תיקיית `/owner` נפרדת — בעלים, מנהלים ושותפים עובדים תחת מסלולי ברוקר עם ניווט מותאם (`navigation.ts`, `PARTNER_NAV`).

| יכולת | מצב | מיקום | פער מול אדמין |
|--------|------|--------|----------------|
| נכסים מנוהלים — רשימה | חזק | `PropertiesPage` | אדמין: צפייה גלובלית ללא עריכה גורפת |
| נכס — workspace מלא | חזק | `PropertyDetailPage`, `usePropertyWorkspace` | טאבים: יחידות, שוכרים, חוזים, תשלומים, מסמכים, חתימות |
| יחידות גלובלי | חזק | `UnitsPage` | — |
| שוכרים | חזק | `TenantsPage`, `TenantDetailWorkspace` | messaging/docs מאחורי flags |
| חוזים | חזק | `LeasesPage`, `leasesService` | AI import ב־WP-AI-LEASE |
| דוחות | חלקי | `ReportsPage` | לא מוצג באדמין |
| CRM (לידים, משימות, הסכמים) | חזק | דפי ברוקר | מחוץ לסCOPE אדמין נכס |
| שיווק / מכרזים | נפרד | marketing-listings, auctions | לא חלק מנכס מנוהל |

**סיכון ידוע:** `PropertyDetailPage` מאפשר ל־`isAdminRole` חלק מפעולות UI (למשל שיתוף) — **אין** להתייחס לזה כאל מדיניות: drill-down אדמין חדש מפריד צפיית פלטפורמה מול מרחב עסקי.

---

## 3. שיתופי נכסים (`property_shares`)

| יכולת | קיים | פער |
|--------|------|-----|
| רמות `view` / `edit` / `admin` | כן | אין טבלת grants מפורשת ל־«צפיית אדמין בכספים» |
| אדמין — רשימה גלובלית | `fetchAdminPropertyShares` | — |
| claim בהרשמה | Auth flow | — |
| קישור לניהול עסקי | לוגיקה חדשה `adminPropertyAccess` | דורש RLS + Audit (מסמך נפרד) |

---

## 4. יחידות (`property_units`)

| יכולת | קיים | פער |
|--------|------|-----|
| CRUD ב workspace ברוקר | כן | אדמין: צפייה בלבד ב־drill-down |
| סטטוס תפוסה / תחזוקה | כן | Maintenance — דק (אין work orders) |
| הצגה בטבלה | `ManagedUnitsTable` | משומש read-only באדמין |

---

## 5. שוכרים וחוזים

| יכולת | קיים | פער |
|--------|------|-----|
| חוזים פעילים, VAT, חידושים | `leasesService` — חזק | versioning / AI |
| שוכרים לפי נכס | `fetchTenantsForProperties` | פורטל שוכר (`/tenant`) — חסר |
| חתימות ו־PDF | Edge signing + PDF | — |
| אדמין — drill-down חוזים/שוכרים | scaffold בענף זה | מיסוך PII לצפיית פלטפורמה |

---

## 6. כספים (Finance)

| יכולת | קיים | פער |
|--------|------|-----|
| כרטסת | `PropertyFinancePanel`, טבלאות ledger | `VITE_ENABLE_FINANCE_LEDGER` — בפרוד לרוב כבוי |
| lease_payments היסטורי | `ManagedPaymentsSection` | נפרד מכרטסת |
| תשלומים אונליין | Edge payment-* | אינטגרציות / iCount אסור ללא אישור |
| אדמין | סיכום הכנסה ברשימה בלבד | אין כרטסת ללא הרשאת עסק |

---

## 7. Business Owner Dashboard

אין מסך «בעלים» ייעודי נפרד מ־`/broker`. בעלים עם role `owner` מנותבים ל־`/broker` (כללי הפרויקט). יכולות «בעלים» = נכסים בבעלות + שיתופים + (למפתחים) `/admin` אם role=`admin`.

| צורך | מצב |
|------|------|
| תמונת תפוסה והכנסה | Home ברוקר + Property workspace |
| הרשאות צוות | שיתוף נכסים |
| הפרדה מאדמין פלטפורמה | חלקית ב־UI; דורש הקשחת RLS (טיוטה) |

---

## 8. סיכום פערים ל־WP-ADMIN-PROP

1. **Drill-down אדמין מקצועי** — בפיתוח בענף (routes + UI scaffold).
2. **אין עריכה גורפת לאדמין** — גישת עסק רק דרך שיתוף/בעלות.
3. **כספים רגישים** — גרסת שרת: grants + audit (טיוטת RLS).
4. **PII שוכרים** — מיסוך בצפיית פלטפורמה.
5. **איחוד עם שיתופים / אישורים** — קישורים, לא זרימה אחת.

---

## 9. נתיבי UI (ענף זה)

| נתיב | תיאור |
|------|--------|
| `/admin/properties` | רשימת נכסים (קיים, קישור לשורה) |
| `/admin/properties/:id` | drill-down ניהולי |
| `/admin/properties/:id?tab=units\|leases\|tenants\|shares\|finance` | לשוניות |
| `/broker/properties/:id` | מרחב ניהול עסקי — רק כפתור מפורש בהרשאה |