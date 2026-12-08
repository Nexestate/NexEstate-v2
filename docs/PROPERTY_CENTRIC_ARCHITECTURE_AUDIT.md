# Property-Centric Architecture — Business & Technical Audit

**תאריך:** 2026-12-07 · **Repo:** Nexestate/NexEstate-v2 · **Supabase ref:** `ynpdtbgmbunntckqmcaf`

הנחיות אלו **גוברות** על `NAVIGATION_IA_AUDIT.md` במקרה של סתירה.

---

## 1. מיפוי לפני השינוי

### מסד נתונים (מהקוד והמיגרציות המקומיות)

| טבלה | תפקיד עסקי |
|------|------------|
| `properties` | רשומת נכס **יחידה** — כתובת, סוג (`kind`), סטטוס שיווק (`status`), מחיר, `broker_id` |
| `property_units` | יחידות בתוך נכס |
| `tenants` | שוכרים, מקושרים לנכס/יחידה |
| `leases` | חוזי שכירות |
| `payments` | תשלומים (מסוננים לפי נכסים נגישים) |
| `clients`, `leads`, `tasks` | CRM |
| `property_shares` | שיתוף נכסים (partner/manager) |
| `auctions` | מכירות פומביות |
| `signing_links` | חתימה דיגיטלית (CRM, נפרד מחוזי שכירות) |

**אין** טבלת `marketing_listings` נפרדת בקוד הנוכחי — שיווק וניהול חולקים את אותה טבלת `properties`.

### Routes מרכזיים (`/broker/*`)

| נתיב | מודול | מקור נתונים |
|------|--------|-------------|
| `/broker/properties` | נכסים מנוהלים (תיק) | `fetchProperties` + `fetchSharedWithUser` |
| `/broker/properties/:id` | Workspace נכס | `usePropertyWorkspace` |
| `/broker/my-properties` | "נכסים שלי" (שיווק) | **`fetchProperties(broker_id)` — זהה לבעלות** |
| `/broker/units`, `/tenants`, `/leases`, `/payments` | תצוגה מרוכזת גלובלית | מסנני נכסים נגישים; `?property=` מפנה ל-workspace |
| `/broker/documents` | כספת מסמכים גלובלית | שוכרים בכל הנכסים |
| `/broker/leads`, `/clients` | CRM | אותו `LeadsPage`, לשוניות שונות |
| `/broker/reports` | דוחות | אגרגציה על כל הנכסים |
| `/broker/auctions` | מכירות פומביות | `auctions` + בחירת `properties` |

### כפילויות ומטרות עסקיות

| נושא | ממצא |
|------|------|
| **נכסים מנוהלים vs נכסים שלי** | **אותה רשומת DB** (`properties.id`) כאשר המשתמש הוא `broker_id`. אין שתי שורות ל"בניין שקטל" — **כפילות תצוגה**, לא כפילות DB. |
| **ניהול vs שיווק** | כיום לא מופרדים בסכמה: `status` (`for_sale` / `for_rent` / …) משמש גם לתצוגת שיווק וגם לכרטיס נכס. |
| **יחידות גלובלי vs בנכס** | אותו `ManagedUnitsSection`; ניווט property-scoped הוא המקור המועדף. |
| **שוכרים/חוזים/תשלומים** | אותם רכיבים משותפים; גלובלי = אגרגציה לדוחות/קישורים. |
| **כספת מסמכים vs מסמכי שוכר בנכס** | אותה לוגיקת `tenantDocumentsService`; גלובלי = כל השוכרים. |
| **הסכמים (חתימה)** | CRM נפרד מחוזי שכירות — נשאר, נגיש מנכס ב"עוד". |

### מודולים שלא יוסרו

מכירות פומביות, CRM, דוחות, כספת גלובלית, נתיבי legacy — נשמרים לתאימות, קישורים פנימיים ודוחות מרוכזים.

---

## 2. מבנה מוצר וניווט חדש (יעד)

### Sidebar

**ראשי:** לוח בקרה · התראות  

**ניהול נדל"ן:** נכסים מנוהלים (רשימה + בחירת נכס קומפקטית) · דוחות וניתוחים  

**שיווק ותיווך:** נכסים לשיווק · מכירות פומביות  

**ניהול עסקי:** לקוחות · לידים · משימות  

**חשבון:** פרופיל · הגדרות · תמיכה (קישור)

פריטים שהוסרו מהסיידבר (נתיבים נשמרים): יחידות, שוכרים, חוזים, תשלומים, כספת, הסכמים — גישה דרך נכס או תצוגה מרוכזת ממסך הנכסים / דוחות.

### Workspace נכס

סקירה · יחידות · שוכרים · חוזים · תשלומים · מסמכים · **עוד:** תחזוקה · פעילות · משימות · הסכמי חתימה

שורת sticky **אחת** (גלילה אופקית + תפריט עוד).

---

## 3. הבדל עסקי: מנוהל מול שיווק

| | נכס מנוהל | נכס / מודעה לשיווק |
|--|-----------|-------------------|
| מטרה | תפעול, שוכרים, חוזים, תשלומים, תחזוקה | פרסום, לידים, שיתוף, מחיר מבקש |
| מסך כניסה | `/broker/properties` → workspace | `/broker/marketing-listings` (alias: `/broker/my-properties`) |
| סינון UI (בלי migration) | כל נכס מורשה | `status ∈ { for_sale, for_rent }` **וגם** `visibility ∈ { public, off_market }` (כוונה מפורשת) |
| כפילות רשומה | אותו `properties.id` יכול להופיע בשניהם **רק אם** יש לו סטטוס שיווק פעיל — מכוון עד קישור `listing ↔ unit` |

---

## 4. רשומות כפולות בפרודקשן

**לא אומתו נתוני לקוח בפרוד** (ללא גישת DB בחינה זו).

מסקנה מהקוד: הופעה כפולה של אותו שם (למשל בניין שקטל) תחת "מנוהלים" ו"שלי" = **רשומה אחת**, שני מסכים עם `fetchProperties` חופף.

אימות מומלץ לבעלים (SQL read-only):

```sql
-- count properties for broker; compare id sets between modules
SELECT id, title, status, broker_id FROM properties WHERE broker_id = '<uuid>';
```

---

## 5. פרסום מנכס מנוהל

- **פרסום נכס (מסחרי):** `featured` + סטטוס שיווקי (PR #27) — לא מסיקים כוונה מ־`visibility` בלבד.
- **פרסום יחידה פנויה:** טיוטת UI ב־`UnitListingDraftModal` — localStorage בלבד ב־`VITE_QA_DEMO` / `VITE_ENABLE_MARKETING_LISTING_DRAFT`; **אין כתיבה ל־DB** עד PR #28 `marketing_listings`.
- ראה `docs/DRAFT_LISTING_LINK_TO_UNIT.md`.

---

## 6. יישום בקוד (סבב זה)

- `navigation.ts`, `MobileBottomNav`, `Sidebar` + `PropertySidebarPropertyTree` — עץ נכס מתקפל, מונים ליחידות/שוכרים
- `propertyNav.ts`, `PropertySubNav` — «עוד» בתוך שורת הגלילה; סנכרון routes עם הסיידבר
- `propertySidebarNav.ts`, `workspaceFilterParams.ts` — קישורי KPI (`unitStatus`, דוחות, תשלומים)
- `ReportsPage` — סינון `?property=` + `period`
- `StatCard` אינטראקטיבי; `ManagedUnitsSection` מפריד פנויות/שמורות
- `AgreementsPage` — גלובלי + `?property=`; פריט «הסכמים לחתימה» תחת ניהול עסקי
- `MyPropertiesPage` → שיווק; `lib/marketingListings.ts`
- `GlobalPortfolioBanner` על מסכים גלובליים