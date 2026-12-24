# NexEstate — Master Development Program

**מקור אמת מרכזי לתכנון** (משלים את `docs/comms-audit/FUTURE_ADMIN_COMMS_ROADMAP_HE.md` — לא מחליף משימות קיימות).  
**יעד:** `Nexestate/NexEstate-v2` · Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co` · Vercel `nexestate_v2`  
**עודכן:** 24.12.2026

## מצב אחרי מיזוג #239 — 24.12.2026
- **#239** ב-`main` (`e34e4af`) ופורסם לפרודקשן.
- כרטסת שוכר/נכס/יחידה לקריאה בלבד. כתיבת כרטסת נשארת כבויה.
- Stage 2+3+3b, Stage 4 והוצאות אושרו ולא הוחלו: אין ערוץ כתיבת SQL ואין גישת Vercel לשינוי דגלים ב-`nexestate_v2`.
- פרוד: 29/31/30. persist כבוי. יתרת כרטסת חסרה אינה אפס.

## מצב אחרי אישור הפעלה וחסימת כתיבה — 24.12.2026
- אישור בעלים להחלה קיים. הסוכן לא החיל בפרוד כי אין ערוץ כתיבה מורשה פעיל.
- מודולים: יתרת כרטסת חסרה אינה אפס; הוצאות/חשבוניות/תחזוקה/התראות/דוחות חודדו לשימוש יומיומי.
- persist וכרטסת כבויים. Stage 2+3+3b והוצאות עדיין ממתינים להחלה ידנית ב-SQL Editor.

## מצב אחרי חבילה מאוחדת — 24.12.2026
- מסלול מומלץ: SQL אחד ל-Stage 2+3+3b, אחר כך Stage 4 באישור נפרד.
- היסטוריית שכירות מוצגת בשמות ברורים בכרטיסי יחידה, שוכר וחוזה.
- חוזה עתידי במסך החוזים הוא רק חוזה לא פעיל שתחילתו אחרי היום. Playwright ממוקד עבר אחרי תיקון איתור השדות.
- הוצאות וחשבוניות: חבילה מרוכזת נפרדת. persist וכרטסת כבויים.
- **#237** ב-`main` (`492cba9`). אין החלה בפרוד בלי אישור.

## מצב אחרי חבילת הפעלה והוצאות — 24.12.2026
- Stage 1 סגור. Stage 2 נשאר עצמאי. נוספו מסלולים מאוחדים ל-Stage 3, 3b והוצאות.
- הרשאות persist מיושרות לבעלות/שיתוף עריכה. נעילות אחידות להחלה, תיקון, הפעלה וביטול.
- הוצאות: מסך, רישום אחרי אישור, ביטול בלי מחיקה. טבלה ודלי חשבוניות עדיין לא הוחלו.
- persist כבוי. אין החלה בפרוד בלי אישור.
- **#235** ב-`main` (`4065421`).

## מצב אחרי לוגיקה עסקית לייבוא — 24.12.2026
- Stage 1 סגור. Stage 2 נשאר עצמאי וניתן להחלה בלי Stage 3.
- Stage 3: מסלול נפרד לכל operation, snapshots בשרת, תיקון עם בדיקת פעולות מאוחרות, הפעלה/ביטול חוזה עתידי, בלי המצאת מע״מ.
- persist כבוי. אין החלה בפרוד בלי אישור.
- הוצאות תפעול: מסך ייעודי ורישום מחשבונית אחרי אישור. הטבלה המוחזקת לא הוחלה.

## מצב אחרי Stage 1 — 24.12.2026
- Stage 1 הושלם: ניקוי UAT בממשק Storage, רישום `20261219130000`. MCP קריאה בלבד: 29/31/30, 12 קבצים בלי `.emptyFolderPlaceholder`.
- Stage 2/3/3b לא הוחלו. persist כבוי. בידוד Storage בפרוד לא אומת בחשבון זר.
- **#233** ב-`main` (`2ee925d`). חבילה מעודכנת: שער persist בשרת, ACL/`proconfig`, שדות מאושרים מול חסרים, תיקון כולל שדות מורחבים.

## מצב אחרי #231 — 24.12.2026
- **#231** ב-`main` (`b70a4f1`). persist כבוי. Stage 2/3/3b לא הוחלו.
- חבילת הפעלה: Stage 3 ו-3b באותה טרנזקציה; persist חסום עד 3b. קודי SQL מלאים: `docs/owner-activation-pack/OWNER_SQL_COPY_PASTE_HE.md`.
- בידוד Storage בפרוד: מדיניות בלבד. בדיקות שליליות מלאות — מבודד.

## מצב אחרי #230 ו-UAT רענון — 24.12.2026
- **#230** בפרוד (`4779cce`): שחזור טיוטה ו-`session.json` מ-Storage. **UAT רענון עבר** — «המסמך נטען מהאחסון הפרטי בשרת.»
- **Stage 1 helper** הוחל; רישום `20261219130000` ממתין לניקוי UAT (Storage UI/API בלבד, לא SQL) ואז `record-stage1-migration.sql`.
- **persist כבוי.** Stage 2 / 3 / 3b לא הוחלו. חבילה: `docs/owner-activation-pack/README_HE.md`. מעבר מחשבים: `docs/WORKSPACE_HANDOVER_HE.md`.

## מצב אחרי Stage 1 Storage — 23.12.2026 (ערב)
- **Stage 1 הוחל ידנית** בפרוד (`20261219130000` helper + מדיניות). Preflight/Verify עברו; MCP קריאה בלבד תואם. העלאת UAT אומתה: PDF + `session.json` ב-Storage. Rollback: `stage1-storage-rollback.sql` / held rollback.
- #229 פורסם (`86a06e8`). **persist כבוי.** טבלת `lease_rental_history` ו-RPC אטומי **לא** הוחלו — Stage 2/3 רק באישור נפרד.
- יעד הפיתוח המרכזי נשאר ייבוא חוזים אמיתי. שחזור טיוטה מהשרת, שדות חוזה נוספים וחוזים עתידיים מתקדמים בלי להפעיל persist.
- CI: `unit-and-build` ו-Playwright רצים על כל PR (כולל תיעוד) כדי לאפשר required checks בלי לחסום docs. ל-`Adwrks365` עדיין אין admin לשינוי ruleset.
- חבילת הפעלה לבעלים: `docs/owner-activation-pack/README_HE.md`. persist כבוי עד אישור שלב 4.

## החלטות בעלים — 23.12.2026
- המערכת בפיתוח, בלי לקוחות מסחריים. כל המשתמשים כרגע של הבעלים לבדיקה.
- גיבוי מלא ושחזור מאומת הם תנאי להשקה מסחרית, לא תנאי לכל שינוי בפיתוח.
- אין איפוס סיסמת Postgres, PAT חדש, שדרוג חבילה, מחיקת נתונים או תיקון ידני של חוזים בלי אישור.
- לפני שינוי רגיש: ייצוא נקודתי של הרשומות וההגדרות המושפעות.

## החלטות בעלים — 22.12.2026
- אין שכתוב מלא. שומרים תשתית קיימת, שיווק, תיווך ואתר ציבורי.
- ניהול נכסים/יחידות/שוכרים/חוזים בעדיפות ראשונה, בלי לבטל יכולות קיימות.
- הנתונים העסקיים הנוכחיים הוזנו בפיתוח ואינם בהכרח עדכניים. **אין** תיקון ידני של 28 חוזי מע״מ או 11 חוזים שפגו בסבב זה.
- ייבוא חוזים הוא המסלול לעדכון מבוקר של שוכר, יחידה, חוזה, מע״מ, הצמדות, אופציות, ערבויות ומועדים — רק אחרי אישור משתמש, בלי דריסת שדה חסר ובלי הסקת תשלום מחוזה.
- אין רכישת שירותים, API בתשלום, שינוי מיתוג חי, או מיגרציית פרודקשן בלי אישור.
- Vercel Hobby נשאר כל עוד השימוש עומד בתנאים.
- PR #212 כבר ממוזג. אין push ישיר ל-main.

## עקרונות ביצוע
- פיתוח מואץ בענפים נפרדים · PR ממוקדים · Preview/CI ללא עצירות שגרתיות.
- **אין** לפרש אישור פיתוח כאישור Production (Migration / Edge / Secrets / מיילים / שינוי נתונים).
- אין לפתח מחדש יכולת קיימת לפני Inventory.
- Kill Switch שליחת מענה C1 נשאר **כבוי** עד UAT מאושר + Allowlist.
- PR #118 ללא שינוי · Migration 62000 לא · Video Studio OFF.
- FE/docs בסיכון נמוך ניתנים למיזוג עצמאי; Backend/Edge/RLS/migrations — רק באישור מרוכז.

## תוכנית P0–P3 (מעודכנת 22.12)
| מסלול | מיקוד | מצב |
|------|--------|------|
| P0 אבטחה/גיבוי | גיבוי מלא, Storage, בידוד שוכר, סיסמה, ניטור | גיבוי חלקי · מיגרציות מוחזקות · סיסמת localStorage הוסרה בקוד |
| P0/P1 ייבוא | ספק ניתן להחלפה, mock, סכמה, הערכה מקומית, עדכון אטומי | DEVELOPMENT · אין ספק חיצוני |
| P1 ליבה | קליטת שוכר, כרטיס שוכר, חוזים, כספים, דשבורד | דשבורד וקליטה ללא חוזה בקוד · כספים בלי סליקה |
| P2 עיצוב | שפה אחידה בהשראת Bspace, בלי החלפת לוגו | התחלה בדשבורד ובתוויות דמי שכירות |
| P3 עתידי | עוזר AI, חשבוניות, SaaS, אתר, שיווק | נשמר בתוכנית · לא מופעל |

---

## Inventory מודולים (מצב נוכחי)

| תחום | מצב | קיים בקוד / תשתית | פער עיקרי |
|------|------|-------------------|-----------|
| Comms A | COMPLETED | `notify-public-inquiry` v3 · claim/idempotency · Retry FE | — |
| Comms B | DEPLOYED / UAT UI | `/admin/support` Professional Center | Owner visual UAT |
| Comms C1 | DEPLOYED · email disabled | Edge `admin-reply-inquiry` v1 · tables/RPC · Kill switch | UAT send + Allowlist PR #144 (לא פרוס) |
| Comms C2 | DEVELOPMENT | PR #149 scaffold · Svix · held SQL · kill-switch | **Hold** — אין מיזוג Edge ללא אישור · אין DNS/webhook |
| Notifications D | PARTIAL | PR #147 MERGED · מרכז אדמין שמיש · `emitInApp` (FE) · SQL **held** | מפיקי Edge/RPC · העדפות DB · dedupe שרת |
| Sprint E Users | COMPLETED | `admin-manage-user` · Owner Principal · ban gates | — |
| Admin Users UX | DEPLOYED | PR #146 MERGED | — |
| Admin Properties | DEVELOPMENT | PR #151 drill-down FE (`/admin/properties/:id`) | RLS grants + Audit server |
| Leases | STRONG | 29 leases prod · renew · VAT · agreements/signing · #187 בפרוד | AI import גל 2: נרמול/תאריכים/התאמה — ענף `feature/doc-intelligence-wave-2` · Storage/jobs **חסום** |
| Finance | DEVELOPMENT | ledger flag · Reports · automations prefs (local) PR #154 | חובות · server automations · AI invoices |
| Tenants | DISCOVERY→DEVELOPMENT | messaging/docs flags | פורטל שוכרים MVP |
| Maintenance | DISCOVERY→DEVELOPMENT | `MaintenancePanel` | work orders · vendors |
| MFA | DISCOVERY | roadmap | TOTP/MFA |
| AI Assistant | DISCOVERY | — | מדיניות פרטיות |
| Reports/Forecast | DISCOVERY | ReportsPage | forecasting |
| AI Invoice Import | DISCOVERY | — | אחרי Finance + AI Lease |
| Video Studio | OFF | flag gated | נשאר OFF |
| Backup/DR | DEVELOPMENT | PR #148 MERGED · S4/Wave2 synthetic | אין ייצוא prod · אין off-site ללא אישור |
| Auth MFA | DISCOVERY | Email/Google/password | אין TOTP |
| Signing/PDF | STRONG | PDF + signing links | — |
| Storage | STRONG · **helper פרוד 23.12** | media · tenant-docs · proofs · `ai-lease-imports` | רישום מיגרציה + UAT העלאה בעברית · broker-public-media UAT |
| AI Lease Import | DEVELOPMENT · #212 MERGED | טיוטת אמת · OCR מקומי · שער בדיקה · ספק מקומי ניתן להחלפה | היסטוריה + RPC · persist · מדידת דיוק על מסמכים סינתטיים |
| מיתוג / UI | PREVIEW | `/brand-preview` — 3 חלופות + mock דשבורד/טפסים בהיר/כהה | בחירת בעלים לפני פרוד |

### Edge Functions (רשימה)
`admin-reply-inquiry` · `admin-manage-user` · `notify-public-inquiry` · `notify-share` · `send-email` · `send-signing-link` · `send-signed-copy` · `get-signing-link` · `complete-signing` · `generate-agreement-pdf` · `send-tenant-messages` · `public-sitemap` · `payment-webhook` · `init-payment-session` · `complete-payment-checkout` · `issue-invoice` · `save-integration-connection` · `admin-import-deals`

**חסרים / לא פרוסים:** `check-alerts` · `support-inbound-email` (קוד ב־PR #149 בלבד — **Hold**).

### ממצאי Inventory מורחבים (17.12.2026)
- **Admin ACL:** `/admin/*` ל־`admin`/`superadmin` בלבד; Owner Principal הוא דגל חשבון.
- **Finance:** ledger כבוי בפרוד אלא אם `VITE_ENABLE_FINANCE_LEDGER=true`.
- **Tenant portal:** אין מסלול `/tenant` בפרוד; flags.
- **Adapters:** iCount **אסור** ב־NexEstate ללא אישור.
- **Migration 62000 / 162000:** לא להחיל.
- **Infra לשימוש חוזר:** `invokeEdgeFunction` · `productCapabilities` · `_shared/resend.ts`.

---

## חבילות עבודה (Work Packages)

### WP-C1-UAT — Allowlist + Controlled Send
| | |
|--|--|
| סטטוס | PR #144 OPEN · **אין Deploy** |
| תלויות | כתובת בדיקה מאושרת בעלים |
| קבלה | Allowlist fail-closed · שליחה אחת · Audit · Kill switch חזרה ל־true |
| חוסם Production | כן |

### WP-C2 — Inbound Email Threading
| | |
|--|--|
| סטטוס | **DEVELOPMENT · HOLD למיזוג** · PR #149 (Edge `verify_jwt=false` + signature) |
| תלויות | C1 יציב · אישור deploy מרוכז |
| קבלה | Signature+Replay · idempotency · thread match · local Edge HTTP |
| חוסם | DNS / Webhook / Secrets / Edge deploy |

### WP-D — Notifications Platform
| | |
|--|--|
| סטטוס | **DEVELOPMENT** · FE מרכז אדמין + Wave 2 libs (מיזוג FE מותר; SQL held) |
| תלויות | מפיקי C1/C2/Backup |
| קבלה | אירועים · read/unread · dedupe · prefs · deep links בטוחים |
| ענף | `feature/d-admin-notifications-center` |

### WP-BACKUP — Database Backup & DR (P1)
| | |
|--|--|
| סטטוס | **DEVELOPMENT** · PR #148 **MERGED** (כלי סינתטי בלבד) — **לא** COMPLETED |
| תלויות | אישור לפני תשלום / ייצוא / off-site |
| מסמכים | `BACKUP_DR_DISCOVERY_HE.md` · `BACKUP_WAVE2_PLAN_HE.md` · `scripts/backup/*` |

### WP-ADMIN-PROP — Admin Property Management
| | |
|--|--|
| סטטוס | **DEVELOPMENT** · PR #151 FE drill-down (מיזוג FE מותר) |
| תלויות | הפרדת Platform Admin vs Business Owner |
| קבלה | צפייה ניהולית · אין grant גורף · Audit שרת |
| מסמכים | `WP_ADMIN_PROP_INVENTORY_HE.md` · `WP_ADMIN_PROP_RLS_DRAFT_HE.md` |

### WP-ADMIN-UX — Admin Users UX Polish
| | |
|--|--|
| סטטוס | **DEPLOYED** · PR #146 MERGED (`fc8392a`) |

### WP-AI-LEASE — AI Lease Import
| | |
|--|--|
| סטטוס | **DEVELOPMENT / Production stabilize** · PR #184 **MERGED** (`937fc6f`) · באנדל חי `index-N0eSKyWC.js` |
| פורסם | #178 ייצוב ייבוא · #179 נספח/מחשבון/תחזית · #180 עוזר תפעולי · #181 · #182 התאוששות טיוטות · #183–#184 שדות בדיקה מורחבים |
| אומת בחי | HTTP 200 אחרי #184; GRANT עדיין חסר; `storage.objects` = 0; 29 חוזים ללא שינוי; כניסה מחוברת לא אומתה בסשן |
| Storage helper | **הוחל 23.12** (ידני SQL Editor). שורש 42501 על קריאות שמושפעות ממדיניות הציבור — תוקן במדיניות `broker_public_media_public_read` |
| מיגרציה מוחזקת | לא להחיל `20261219120000`. `20261219130000` הוחל בפרוד; `record-stage1-migration.sql` ממתין אחרי UAT אפליקציה |
| דרישות פתוחות | רענון UAT מהשרת · ניקוי מסמך בדיקה · רישום Stage 1 · Stage 2 היסטוריה · Stage 3 RPC · OCR מסחרי · persist כבוי |
| מסמכים | `docs/ai-lease/OCR_ENGINE_COMPARISON_HE.md` · `docs/LOCALSTORAGE_BUSINESS_INVENTORY_HE.md` |
| תלויות | גיבוי מאומת · אישור GRANT/RLS · חשבון QA מבודד · אין ספק OCR חיצוני בלי אישור |
| קבלה | human approve · אין overwrite · אין הכרזת Production לפני אימות אובייקט Storage |

### WP-FIN — Finance & Automations
| | |
|--|--|
| סטטוס | **DEVELOPMENT** · PR #154 FE (העדפות localStorage בלבד) · ענף #228: סיכום `finance_property_balances` בתשלומים/דוחות |
| תלויות | Finance flag · human approval |

### WP-OPS — Maintenance + Tenant Portal + Vendors
| | |
|--|--|
| סטטוס | **DISCOVERY / DEVELOPMENT** (ענפים חדשים) |

### WP-GROWTH — AI Assistant / Reports / MFA / AI Invoice
| | |
|--|--|
| סטטוס | **DEVELOPMENT** · עוזר כללים מקומי בלי ספק חיצוני · דוח שינוי שכירות מחוזים שמורים |
| תלויות | מדיניות פרטיות · Video Studio OFF · אין OCR מסחרי מוכח |

---

## סדר שחרור / מיזוג
1. ~~#146 Admin UX~~ MERGED  
2. ~~#148 Backup synthetic~~ MERGED  
3. ~~#150 AI Lease Stage 1 FE~~ MERGED  
4. ~~#147 Notifications FE (+ held SQL)~~ MERGED  
5. ~~#151 Admin Property FE~~ MERGED (`7374054`)  
6. **#149 C2** — רק אחרי אישור רגיש (Edge) — Release Hold pack  
7. #144 C1 allowlist — רק אחרי כתובת UAT  

## קריטריוני קבלה
Inventory → Spec → Branch → Tests → Preview → Docs → PR.  
עצירה לאישור: Production / Secrets / תשלום / נתונים אמיתיים / Edge / RLS apply.

## מיתוג, תוכן, קהלי יעד וחוויית משתמש רב-תחומית — 24.12.2026

החזון: פלטפורמת נדל״ן רחבה לשוק הישראלי, לא לוח דירות בלבד. אין ליצור תפקידים חדשים או לשנות הרשאות לצורך שיווק. קהל שיווקי אינו תפקיד טכני.

### מצב התוכן הקיים

| משטח | מצב | הערה |
|------|------|------|
| כותרת הבית «מצא. פרסם. סגור עסקה.» | קיימת ודורשת שיפור | מדויקת לעסקה, צרה לחזון |
| תת-כותרת עם חתימה דיגיטלית | קיימת ודורשת שיפור | חתימה היא יכולת משלימה, לא המסר הראשי |
| `/solutions` לחמישה קהלים | קיימת ופעילה | מתווכים, משרדים, בעלים, מנהלים, רוכשים |
| אודות / שירותים | חסרה | אין `/about` ואין `/services` |
| חיפוש חכם | קיימת חלקית | מנתח עברית מבוסס חוקים בשוק החי; שאילתת הבית לא מוחלת אוטומטית |
| הרשמה לפי קהל | קיימת חלקית | `?role=` קיים בקוד ולא מחובר למסך ההרשמה |
| יזם / משקיע | קיימת חלקית | אפשר להירשם, אין דשבורד |
| עברית / אנגלית | קיימת חלקית | הממשק עברי; מונחים כמו Reels ו-CRM מעורבים |

### המלצת מסר לעמוד הבית

כותרת מוצעת: **כל עולם הנדל״ן. במקום אחד.**  
תת-כותרת מוצעת: **פלטפורמת נדל״ן לשוק הישראלי, המחברת בין מחפשי נכסים, בעלי נכסים ואנשי מקצוע — עם כלים לחיפוש, שיווק, מידע וניהול.**  
אין להבטיח עסקאות חיות, מפות או מחירי שוק לפני שהמקור מחובר. חתימה דיגיטלית נשארת ביכולות, לא בכותרת.

### קהלים

| קהל | יכולות קיימות | חסר / לשיפור | ערך |
|------|----------------|---------------|------|
| קונה / שוכר | שוק, מועדפים, חיפוש קונה | חיפוש כוונה, השוואה | מציאת נכס |
| מוכר / בעל נכס | פרסום, ניהול, שיתוף | עמוד נחיתה מדויק יותר | שליטה בנכס |
| מתווך / משרד | CRM, התאמות, חתימה, שיווק | מלאי, ייבוא, דוחות | סגירת עסקה |
| מנהל נכסים | יחידות, שוכרים, חוזים, תחזוקה | persist, הוצאות, כרטסת | תפעול |
| יזם / קבלן | תפקיד טכני בלבד | אין דשבורד ואין עמוד פרויקטים | פרויקטים |
| משקיע | תפקיד טכני בלבד | אין דשבורד, אין תשואה חיה | החלטת השקעה |
| עו״ד / שמאי / יועץ משכנתאות | אין קהל ייעודי | עמוד מידע ואחר כך פרופיל | שירות מקצועי |

### חיפוש רב-תחומי — שלבים

1. מיידי: לחבר את שאילתת הבית למנתח הקיים, ולהרחיב ערים וסוגי נכס שכבר קיימים בקטלוג.
2. הבא: כוונה (קנייה, שכירות, השקעה, איש מקצוע, מידע) עם תיקון ידני.
3. תלוי נתונים: עסקאות, מחיר למ״ר, סביבה, פרויקטים ואנשי מקצוע.

אין להמציא תוצאות. אין LLM לחיפוש כל עוד חוקים מספיקים.

## מפות, עסקאות נדל״ן ומרכז מידע בכרטיס נכס — 24.12.2026

### מצב קיים

| יכולת | סטטוס | מיקום |
|--------|--------|--------|
| ספק מפות | חסרה | אין Leaflet / MapLibre / Google / GovMap בקוד |
| קואורדינטות נכס מנוהל | קיימת חלקית | `properties.lat/lng` וגם `latitude/longitude`; אין גיאוקודינג |
| מפת שוק | חסרה | `/market` הוא רשימה |
| מפת עסקאות | קיימת חלקית | `/deals` הוא ממשק הדגמה, בלי עסקאות מאומתות |
| PostGIS | מוכנה להפעלה | זמין בשרת, לא מותקן |
| GovMap | חסרה | אין משתנה סביבה ואין טוקן בקוד |
| עמוד נכס ציבורי | קיימת ופעילה | גלריה, עובדות, תיאור, פנייה |
| מחיר למ״ר, עסקאות, סביבה, משכנתא בכרטיס | חסרה | מחשבון כללי קיים בנפרד |
| מועדפים | קיימת ופעילה | קונה |
| השוואה והיסטוריית מחיר מודעה | חסרה | |
| SEO | קיימת ופעילה | sitemap, canonical, JSON-LD; אין עמודי עיר |
| התאמת לקוח לנכס | קיימת ופעילה | CRM |
| ייבוא CSV עסקאות | קיימת חלקית | אדמין, לא מלאי מתווך |
| ייבוא XML / API מלאי | חסרה | |

### GovMap

לבעלים יש אישור ל-API הציבורי, צמוד לדומיין, ובמועד האישור ללא תשלום. לפי תיעוד GovMap, שכבת עסקאות הנדל״ן ניתנת להדלקה בלבד; אין שליפת נתוני עסקאות ואין לעקוף את החסימה. אין טוקן במאגר. שימוש מומלץ: גושים וחלקות, כתובות ושכבות ציבוריות מורשות, לצד מפת הבסיס.

### מקור עסקאות

| מקור | מצב | שימוש מוצע |
|------|------|-------------|
| גרסאות לעם / גיא זומר | מקור ראשי לפיילוט | API פתוח, שימוש מסחרי לפי הצהרת המפרסם, כ-3.84 מיליון עסקאות עד ספטמבר 2026. העדכון מהרשות נעצר |
| מידע לעם / odata | חלופי | CC-BY, כמיליון עסקאות, עדכון אפריל 2026, כיסוי חלקי |
| nadlan.gov.il | צפייה נקודתית | פתוח חלקית, לא מאגר להורדה |
| רשות המסים ישיר | חסום להורדה המונית | אוקטובר–דצמבר 2026: הזדהות וחסימת הורדה שיטתית. אין scraping |

פיילוט: עיר אחת או גושים סביב נכסים מפורסמים, עם מקור, תאריך עדכון וציון שדה חסר. אין ייבוא ארצי לפני אישור.

### המלצת מפות

מפת בסיס: **MapLibre GL JS** עם אריחי OSM בתשלום מסחרי (MapTiler Flex כברירת מחדל חסכונית).  
GovMap: שכבות מורשות בלבד, לא מפת הבסיס.  
Google Maps: רק אם נדרש גיאוקודינג עברי מדויק, בנפח קטן.  
Mapbox: חלופה, עם רישיון מסחרי לנדל״ן.  
אין להחליף ספק לפני אישור. הלוגיקה העסקית תישאר מנותקת מספק האריחים.

### עלויות משוערות לטעינות מפה בחודש

הערכה לפי מחירונים ציבוריים בדצמבר 2026, לפני מע״מ, לטעינות מפה בלבד:

| נפח | MapLibre + MapTiler Flex | Mapbox GL | Google Dynamic Maps |
|------|---------------------------|-----------|---------------------|
| 1,000 | כלול ב-$30 אם עוברים מתוכנית חינם | חינם עד 50,000 | חינם עד 10,000 |
| 10,000 | כלול ב-Flex | חינם | חינם |
| 50,000 | כ-$30 אם בתוך 25,000 סשנים; אחרת תוספת | חינם | כ-$280 |
| 100,000 | תוספת לפי סשנים, סדר גודל עשרות עד מאות דולר | כ-$250 | כ-$630 |

GovMap API ציבורי: ללא תשלום במועד האישור, עם אפשרות לשינוי מדיניות. אחסון פיילוט עסקאות ב-Supabase: עשרות דולרים לחודש לעיר; מיליוני שורות דורשות אישור נפרד ומדידת נפח.

### השראה, לא העתקה

- לשמר: ניהול נכסים, חוזים, CRM, חתימה, שוק מפורסם והפרדת מידע פרטי.
- מדלן: כרטיס נכס כמרכז מידע, מפה עם טבלת עסקאות, סביבה ומחיר למ״ר.
- TapTrade: מפה ורשימה, פרטיות מיקום, מובייל ודפי עיר. זהו שוק יד שנייה, לא מודל נדל״ן.
- טוב יותר: לחבר מידע ציבורי לניהול העסקי של אותו בעל נכס, בלי לערבב ביניהם.

### שלבי פיתוח

1. מיידי, בלי שירות בתשלום: מסר הבית, חיבור חיפוש הבית, עמודי קהל קיימים, תיקון הרשמה לפי קהל.
2. אחרי אישור מפה: MapLibre על `/market` לנכסים מפורסמים בלבד, בלי כתובת מדויקת אלא אם אושרה.
3. אחרי אישור מקור: פיילוט עסקאות לעיר אחת, טבלה ומפה מסונכרנות, שדות חסרים גלויים.
4. אחר כך: GovMap לשכבות מורשות, מחיר למ״ר, סביבה, SEO ערים.
5. מאוחר: קידום ממומן, פרויקטים, אנשי מקצוע, מחשבוני משכנתא ותשואה על נתונים אמיתיים.

כל שלב שדורש שירות, ייבוא או מיגרציה ממתין לאישור בעלים.

## מצביע לדוחות
- Comms roadmap: `docs/comms-audit/FUTURE_ADMIN_COMMS_ROADMAP_HE.md`
- C1 UAT: PR #144 · `…/sprint-c1/UAT_ALLOWLIST_RUNBOOK_HE.md`
- rls_auto_enable: PR #143 MERGED
