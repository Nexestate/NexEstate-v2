# חבילת הפעלה ידנית — NexEstate

**יעד בלבד:** Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`  
לפי דיווח הבעלים Stage 2+3+3b הוחל ידנית וכל 13 הבדיקות עברו. אין להריץ שוב. ספירות אחרי ההחלה 29 חוזים, 31 שוכרים, 30 יחידות, writes_enabled=false. שני חיבורי Supabase דחו קריאה ו-Vercel לא הציג את nexestate_v2. אין אימות חי נוסף. Persist וכתיבת כרטסת נשארים כבויים לפי המצב האחרון הידוע.

| משאב | נתיב |
|------|------|
| SQL (עותק חבילה) | `docs/owner-activation-pack/sql/` |
| SQL (מראה) | `scripts/manual-sql-editor/` |
| ארכיון Stage 2+3+3b — הוחל | `docs/owner-activation-pack/UNIFIED_STAGE2_3_3B_COPY_PASTE_HE.md` |
| העתקה מלאה הוצאות+חשבוניות | `docs/owner-activation-pack/UNIFIED_EXPENSES_INVOICE_COPY_PASTE_HE.md` |
| שלב 4 | `docs/owner-activation-pack/STAGE4_PERSIST_HE.md` |
| ייבוא חוזה אמיתי ראשון | `docs/owner-activation-pack/FIRST_REAL_LEASE_IMPORT_HE.md` |
| כרטסת פיננסית (כתיבה כבויה) | `docs/owner-activation-pack/FINANCE_LEDGER_ACTIVATION_HE.md` |
| קודי שלבים ישנים | `docs/owner-activation-pack/OWNER_SQL_COPY_PASTE_HE.md` |
| מיגרציות מוחזקות | `supabase/migrations-held/` |

## סדר הפעולות שנותרו

1. בדיקת אבטחה ואישור נפרד לבידוד המסמכים לפי STORAGE_DOCUMENT_ISOLATION_HE.md. בדיקת טריגר ההרשמה בנפרד.
2. Stage 4 לפי STAGE4_PERSIST_HE.md. בדיקת Preflight והפעלת שער השרת לאחר אישור.
3. הפעלת VITE_ENABLE_AI_LEASE_PERSIST=true ב-Vercel Production של nexestate_v2 ופרסום באישור נפרד. לבדוק את השער והדגל יחד.
4. הוצאות וחשבוניות לפי UNIFIED_EXPENSES_INVOICE_COPY_PASTE_HE.md לאחר בדיקת המצב ואישור.
5. ייבוא חוזה אמיתי ראשון בידי הבעלים לפי FIRST_REAL_LEASE_IMPORT_HE.md. לבדוק היסטוריה וספירות מול מצב טרום הייבוא.
6. להשאיר VITE_ENABLE_FINANCE_LEDGER כבוי. אין להפעיל cron או Edge ללא אישור נפרד.
