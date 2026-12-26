# חבילת הפעלה ידנית — NexEstate

**יעד בלבד:** Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`  
לפי דיווח הבעלים Stage 2+3+3b הוחל ידנית וכל 13 הבדיקות עברו. אין להריץ שוב. ספירות אחרי ההחלה 29 חוזים, 31 שוכרים, 30 יחידות, writes_enabled=false. פלט ה-Preflight שסיפק הבעלים מאשר את הספירות והדגל. חבילת האבטחה הותאמה לפלט. יש לבצע בדיקות יעד לפני אישור. Persist וכתיבת כרטסת נשארים כבויים לפי המצב האחרון הידוע.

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

[מסלול ההפעלה העדכני ל־PR #243](RELEASE_243_HE.md) כולל הפרדת האתר, בדיקת הרשאות Edge וסדר פרסום. בידוד מסמכים והגנת הרשמה הושלמו.

1. [חבילת אבטחה](STORAGE_DOCUMENT_ISOLATION_HE.md) לפי סדר האישור והאימות. להפסיק אם בדיקת אבטחה נכשלת. לא להריץ מחדש Stage 2+3+3b.
2. [Stage 4](STAGE4_PERSIST_HE.md) אחרי סגירת חסימות האבטחה. להריץ [Preflight](sql/stage4-persist-preflight.sql). רק אם הכול תואם, כולל writes_enabled=false, ולאחר אישור נפרד להפעיל [שער שרת](sql/stage4-persist-enable-server-gate.sql) ולוודא true.
3. ב-Vercel בפרויקט nexestate_v2 וב-Production בלבד לקבוע VITE_ENABLE_AI_LEASE_PERSIST=true ולפרסם באישור נפרד. לוודא התאמה בין הדגל לשער השרת. אם הפרסום נכשל, לפעול לפי הוראות הכיבוי של Stage 4.
4. [הוצאות וחשבוניות](UNIFIED_EXPENSES_INVOICE_COPY_PASTE_HE.md) לאחר אישור עצמאי ובדיקת התנאים. לאמת את החבילה והדלי הפרטי ולבדוק שאין שינוי בספירות העסקיות.
5. [ייבוא חוזה אמיתי ראשון](FIRST_REAL_LEASE_IMPORT_HE.md) בידי הבעלים בלבד. לבדוק ספירות לפני ואחרי, היסטוריה ומניעת כפילות.
6. להשאיר VITE_ENABLE_FINANCE_LEDGER כבוי. הפעלה מתוזמנת של חוזים ממתינה לאישור נפרד.
