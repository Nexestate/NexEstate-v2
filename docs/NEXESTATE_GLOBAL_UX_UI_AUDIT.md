# NexEstate — Global UX/UI Audit

מסמך מעקב לביקורת איכות מוצר (Owner UAT + סקירה עצמאית).  
**Production:** `ynpdtbgmbunntckqmcaf` · **Repo:** Nexestate/NexEstate-v2

## סטטוס גלילה

| עדיפות | נושא | מצב | PR / SHA |
|--------|------|-----|----------|
| P0 | `marketing_listings` permission denied | מיגרציה `20261222103000` בפרוד + QA אבטחה 3/3 | PR hotfix (ממתין) |
| P0 | מע״מ — בסיס ברוטו בחוזים חדשים | `monthly_rent_amount_basis` בשמירה; 20/20 unit; E2E cross-screen 2/2 | PR hotfix |
| P0 | קישור חתימה במובייל | Portal; E2E 5/5 (320–430 + WebKit) | PR hotfix |
| P1 | כפילות «קישור חדש» + | הסרת `addNew` + empty CTA | PR hotfix |

## רשומות מפורטות

### `/broker/marketing-listings` — הרשאות מודעות (Owner P0)

| שדה | ערך |
|-----|-----|
| תפקיד | broker |
| סימפטום | `permission denied for table marketing_listings` |
| חומרה | P0 |
| שורש | בפרודקשן `has_table_privilege('authenticated', marketing_listings, SELECT) = false` — RLS קיים אך אין GRANT לטבלה |
| תיקון | `20261222103000_marketing_listings_authenticated_grants.sql` |
| בדיקה | אחרי מיגרציה: broker טוען refs; anon ללא גישה ישירה לטיוטות |

### מע״מ — סכומים ברוטו (Owner P0)

| שדה | ערך |
|-----|-----|
| דוגמאות רגרסיה | ₪1,600 / ₪4,500 gross → ללא כפל; ₪1,000 net + 18% → ₪1,180 gross |
| שורש | חוזים חדשים נשמרו ב-`monthly_rent_amount_basis=unknown` למרות UI ברוטו |
| תיקון | `leaseVatColumns` + `rentAmountBasisForLeaseStorage` בכל יצירת/עדכון חוזה |
| בדיקות | `rentVat.test.ts`, `rentDisplayConsistency.test.ts` |

### `/broker/agreements` — קישור חתימה במובייל (Owner P0)

| שדה | ערך |
|-----|-----|
| שורש (חשוד) | מודל בתוך עץ layout / scroll כפול / z-index |
| תיקון | `Modal` → `createPortal(document.body)`, `z-[100]` |
| E2E | `e2e-localdb/owner-uat-signing-mobile.spec.ts` @ 390px |

### `/broker/agreements` — כפתורים כפולים (Owner P1)

| שדה | ערך |
|-----|-----|
| תיקון | PageHeader «קישור חדש» בלבד; הסרת `addNew` מניווט הסכמים; empty state ללא CTA |

---

## מלאי מסכים (טיוטה — יושלם בגל הבא)

מקור: `App.tsx`, `config/navigation.ts`, תתי-ניווט נכס.  
**לא סומן PASS** עד צילום מסך + בדיקה פונקציונלית.

- Auth: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`
- Broker: `/broker`, נכסים מנוהלים, שיווק, CRM, הסכמים, הגדרות, אינטגרציות, פרופיל ציבורי
- Admin / Buyer / Public — ראה router

## פגמים פתוחים (גל הבא)

- לוקליזציה (רוסית בפרופיל ציבורי)
- מסך אינטגרציות — לוגואים רשמיים
- Wave B+ / D / E / F לפי Master Plan