# חבילת הפעלה ידנית — NexEstate

**יעד בלבד:** Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`  
**אישור בעלים להחלה ניתן ב-24.12.2026.** הסוכן לא החיל כי ערוץ הכתיבה הזמין הוא קריאה בלבד.  
**persist נשאר כבוי** עד שהחבילה המאוחדת עוברת ומופעל Stage 4.

| משאב | נתיב |
|------|------|
| SQL (עותק חבילה) | `docs/owner-activation-pack/sql/` |
| SQL (מראה) | `scripts/manual-sql-editor/` |
| העתקה מלאה Stage 2+3+3b | `docs/owner-activation-pack/UNIFIED_STAGE2_3_3B_COPY_PASTE_HE.md` |
| העתקה מלאה הוצאות+חשבוניות | `docs/owner-activation-pack/UNIFIED_EXPENSES_INVOICE_COPY_PASTE_HE.md` |
| שלב 4 | `docs/owner-activation-pack/STAGE4_PERSIST_HE.md` |
| ייבוא חוזה אמיתי ראשון | `docs/owner-activation-pack/FIRST_REAL_LEASE_IMPORT_HE.md` |
| כרטסת פיננסית (כתיבה כבויה) | `docs/owner-activation-pack/FINANCE_LEDGER_ACTIVATION_HE.md` |
| קודי שלבים ישנים | `docs/owner-activation-pack/OWNER_SQL_COPY_PASTE_HE.md` |
| מיגרציות מוחזקות | `supabase/migrations-held/` |

## מצב נוכחי (24.12.2026)

- **#240** ב-`main` (`c0953c8`) ופורסם לפרוד. **Stage 1 הושלם**. SQL עדיין לקריאה בלבד.
- ספירות: חוזים 29 · שוכרים 31 · יחידות 30.
- מיגרציה `20261219130000` רשומה.
- Stage 2 / 3 / 3b לא הוחלו. persist כבוי.
- `operating_expenses` ודלי `ai-invoice-imports` לא קיימים.
- כרטסת: אובייקטים קיימים, 0 חיובים/תקבולים. צפייה לקריאה אפשרית אחרי פרסום הקוד. כתיבה כבויה.
- הנתונים העסקיים שייכים לנכס הבעלים. אין לתקן חוזים ישנים עכשיו. ההיסטוריה נשמרת.
- בידוד Storage בפרוד עדיין לא נבדק בחשבון זר.

## מסלול מומלץ — פחות שלבים ידניים

### א. Stage 2+3+3b בחבילה אחת

1. העתיקו במלואו את `UNIFIED_STAGE2_3_3B_COPY_PASTE_HE.md` או `sql/unified-stage2-3-3b-apply-verify-record.sql`.
2. אם מופיעה שגיאה — הטרנזקציה מתבטלת. אין רישום חלקי.
3. אם עבר — טבלת הסיכום חייבת להראות `ok=true` בכל השורות, כולל `persist_writes_enabled=false`.
4. Rollback אחרי הצלחה, ורק אם אין רשומות היסטוריה: `stage3b` → `stage3` → `stage2`, ואז unrecord בסדר הפוך.

המסלול הישן של שלבים נפרדים נשאר זמין ב-`OWNER_SQL_COPY_PASTE_HE.md`.

### ב. שלב 4 — persist, אישור נפרד

ראו `STAGE4_PERSIST_HE.md`. אחר כך `FIRST_REAL_LEASE_IMPORT_HE.md`.

### ג. הוצאות תפעול ואחסון חשבוניות — אישור נפרד

העתיקו במלואו את `UNIFIED_EXPENSES_INVOICE_COPY_PASTE_HE.md`.  
עצמאי מ-persist. אינו מפעיל `VITE_ENABLE_FINANCE_LEDGER`. אין מחיקת Storage.

## תלויות

| שלב | מה מפעילים | רישום | דגל Vercel |
|-----|------------|--------|------------|
| 1 | הושלם | `20261219130000` | — |
| 2+3+3b | חבילה מאוחדת | `20261223160000`, `20261223170000`, `20261224120000` | — |
| 4 persist | שער שרת + דגל | — | `VITE_ENABLE_AI_LEASE_PERSIST=true` |
| הוצאות+חשבוניות | חבילה מאוחדת נפרדת | `20261224140000`, `20261224150000` | — |

שער השרת `lease_persist_runtime.writes_enabled` נוצר כבוי ונשאר כבוי אחרי החבילה המאוחדת.
