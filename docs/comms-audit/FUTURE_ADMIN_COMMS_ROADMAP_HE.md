# מפת דרכים עתידית — אדמין / תקשורת / Auth (תיעוד בלבד)

**תוכנית־על מרכזית (עדיפויות / חבילות / Inventory):** [`docs/MASTER_DEVELOPMENT_PROGRAM_HE.md`](../MASTER_DEVELOPMENT_PROGRAM_HE.md)  
מסמך זה נשמר כמקור לפרטי A/E/B/C/D ומשימות עתידיות — **אין למחוק פריטים קיימים**.

סדר סבבים מאושר:

| סבב | תוכן | סטטוס |
|-----|------|--------|
| **A** | תיקון Retry (NULL claim + FE per-row + Edge outcomes + חסימת uncertain אחרי 24ש׳) | **COMPLETED** |
| **E** | ניהול תפקידים מאובטח + Owner Principal + שערי חסימה | **COMPLETED / PRODUCTION UAT PASS / QA RETIRED** (17.12.2026) |
| **B** | UX/UI מלא לפניות ותמיכה | **DEPLOYED / OWNER UAT PENDING** (17.12.2026) |
| **C** | מענה אישי לפונים (מייל + שרשור) | **C1 DEPLOYED — EMAIL SENDING DISABLED — UAT PENDING** · Allowlist PR #144 (לא פרוס) |
| **C2** | קליטת תשובות מייל | **DISCOVERY** — `SPRINT_C2_INBOUND_DISCOVERY_HE.md` |
| **D** | התראות פנימיות וטכניות | **DISCOVERY** — `SPRINT_D_NOTIFICATIONS_DISCOVERY_HE.md` |
| **Backup/DR** | גיבוי ושחזור עצמאי | **P1 DISCOVERY** — `BACKUP_DR_DISCOVERY_HE.md` |

## סבב A — COMPLETED
- Merge: `170717c` · Edge `notify-public-inquiry` v3 · מיגרציה `61100`
- Production UAT PASS (17.12.2026)

## סבב E — COMPLETED (17.12.2026)

### פרסום
| פריט | ערך |
|------|------|
| Merge #136 (core) | `1ddf979` — מיגרציה `63000` · Owner Bootstrap · Edge `admin-manage-user` v1 |
| Merge #137 (UX) | `d02fbf5` — הארכת Ban ללא Unban · ניתוק סשנים · נעילת תאריך · אזהרת קיצור |
| Production UAT | **9/9 PASS** |
| QA Retirement | **COMPLETED** — בוצע ידנית ע״י הבעלים דרך `/admin/users` |

### פרישת QA — אימות Production (RO)
חשבון: `phase1.qa.admin@nexestate.co` · UUID `bf54e99b-e84f-403a-90c2-d0ab4f4126cb`

| לפני | אחרי (מאומת) |
|------|----------------|
| role `admin` · ban עד 2026-12-24 08:38:47 UTC | role **`buyer`** · ban עד **2027-12-17 11:43:52.456 UTC** (17.12.2027 13:43:52 שעון ישראל) |
| | sessions **0** · refresh tokens פעילים **0** |
| | אין הרשאות Admin · זהות המשתמש ללא שינוי · אין מחיקה |

רצף Audit (כולן `success`, שחקן Owner `e5b63eaa-…`, ללא `unban_user`):
1. `assign_role` admin → buyer · `sessions_revoke_status=ok` (0)
2. `ban_user` → indefinite (`9999-12-31`)
3. `ban_user` → ~שנה (`2027-12-17T11:43:16Z`) — קיצור מ־indefinite באישור מפורש
4. `revoke_sessions` · `sessions_revoked=0` · `status=ok` (אין סשנים פעילים)
5. `ban_user` → `2027-12-17T11:43:52.456Z` (מצב סופי)

### אימות פלטפורמה לאחר סגירה
- Owner Principal יחיד: `e5b63eaa-…` (`viner.michael@gmail.com`) · admin · פעיל
- Broker `nexuservice@gmail.com` · broker · לא חסום
- **29 חוזים** · `63000` כן · `62000` לא
- Edge: `admin-manage-user` v1 · `notify-public-inquiry` v3
- PR #118 OPEN · Video Studio OFF

## משימה עתידית — Admin Property Management & Business Access
**סטטוס:** Roadmap only · **לא לממש כעת** · לא חוסמת סגירת E

היקף מתוכנן:
- כניסה לפרטי נכס מתוך `/admin/properties`
- צפייה בנכס לצורך תמיכה ובקרה
- תכנון הרשאות עריכה מפורשות
- שיתוף נכסים עם משתמשים מורשים
- אפשרות שיוך עסקי לבעלים הראשי לפי אישור מפורש (לא אוטומטי)
- הפרדה ברורה בין דשבורד מערכת לדשבורד עסקי אישי
- Audit לפעולות מנהלים על נתונים עסקיים
- שמירה על בידוד נתוני לקוחות

ממצאי חקירה (Production, RO):
- הנכס **בניין שקטל** (כרמיאל) משויך ל־`nexuservice@gmail.com`
- 30 יחידות · 29 חוזים
- הבעלים הראשי אינו משויך עסקית לנכס; Owner Principal = סמכויות מערכת בלבד

## משימה עתידית — Admin Users UX Polish (ממצאי UAT פרישת QA)
**סטטוס:** Roadmap only · **לא לממש בסגירת E** · שמור מידע טכני מלא ב־Audit

שיפורים מתועדים:
- חיווי הצלחה ברור לאחר פעולות ניהול
- איפוס ורענון טופס החסימה לאחר פעולה מוצלחת
- מניעת אזהרות קיצור מיותרות מתאריך מוצע מיושן
- שמירה על הגנת קיצור חסימה אמיתית
- הסרת מונחים טכניים מהממשק (למשל `banned_until`)
- תרגום פעולות Audit לשפת הממשק
- הצגת המשתמש המבצע והמשתמש שעליו בוצעה הפעולה
- שיפור ניגודיות במצב כהה
- שיפור גלילה ומבנה חלון פרטי המשתמש
- הצגת תאריכים ושעות בצורה אחידה וברורה
- מניעת פעולות חוזרות הנובעות מחוסר ודאות לגבי הצלחה

## משימה עתידית — Database Backup, Disaster Recovery & Restore Verification — **P1**
**סטטוס:** Roadmap only · **לא להפעיל שירות בתשלום / לא לשנות הגדרות גיבוי ללא אישור בעלים**  
**ממצא (17.12.2026, RO על `ynpdtbgmbunntckqmcaf`):** `walg_enabled=true` · `pitr_enabled=false` · `backups=[]` · `physical_backup_data={}` · add-on PITR זמין אך **לא נבחר** (`selected_addons=[]`)

### למה PITR כבוי ורשימת הגיבויים ריקה
- **PITR** הוא add-on בתשלום (לא ברירת מחדל). נדרש בחירה מפורשת ב־Dashboard / Billing.
- **גיבויים יומיים** מסופקים אוטומטית בתוכניות Pro/Team/Enterprise. רשימה ריקה ב־Management API מצביעה על היעדר עותקים נגישים כרגע (תוכנית ללא daily backups, או שחלון הגיבוי הפיזי עדיין לא נפתח / לא נחשף ב־API).
- `walg_enabled=true` מציין תשתית WAL-G/physical זמינה — **לא** אומר שקיים עותק שחזור מוכן.

### פתרונות אפשריים (לאישור בלבד)
| אפשרות | מה זה נותן | עלות משוערת (Supabase) | הערות |
|--------|------------|-------------------------|--------|
| A — וידוא/שדרוג ל־Pro + daily backups | שחזור יומי ~7 ימים | לפי תוכנית Pro | ברירת דרך ראשונה אם עדיין Free / ללא רשימת backups |
| B — PITR 7 ימים | RPO עד ~2 דקות | ~$100/חודש | מחליף daily backups לפי תיעוד Supabase |
| C — PITR 14 / 28 ימים | חלון שחזור ארוך יותר | ~$200 / ~$400 לחודש | לאירועי compliance / RPO קשיח |
| D — Logical dump אוטומטי Off-site | עותק עצמאי מחוץ ל־Supabase | עלות אחסון + אוטומציה | `supabase db dump` / `pg_dump` ל־S3/GCS מוצפן |
| E — שכפול פרויקט (restore-to-new) | בדיקות שחזור מבודדות | זמן + פרויקט זמני | חובה לפני שחזור על Production |

### מדיניות שמירה מוצעת (טיוטה לאישור)
- שמירה מינימלית: **7 ימים** daily או PITR-7
- שמירה מומלצת לעסקים: **14 ימים** PITR או daily Team
- Off-site logical: שבועי + לפני כל Migration/Edge release גדול
- Retention ל־Audit/comms: לא למחוק עותקי pre-release ידניים ב־`docs/comms-audit/release-artifacts/`

### בדיקות שחזור (סביבה מבודדת בלבד)
1. שחזור ל־**פרויקט חדש** (לא על Production).
2. השוואת ספירות: leases / profiles / inquiries / migrations.
3. בדיקת RLS + Owner Principal + ban gates אחרי שחזור.
4. תיעוד RTO/RPO בפועל + דוח לבעלים.
5. **אין** שחזור מלא על Production ללא אישור + חלון תחזוקה.

### מגבלות
- אין להפעיל PITR / לשנות compute / custom domain ללא אישור.
- אין למחוק נתונים כחלק מבדיקת Rollback.

## סבב B — ממשק פניות ותמיכה (DEPLOYED / OWNER UAT PENDING)

### פרסום (17.12.2026)
| פריט | ערך |
|------|------|
| PR | #139 |
| Approved HEAD | `3fdb0947c8a5706de44ef2ea34884dfa53ce0250` |
| Merge SHA | `abfa027f9be9ae87888865a72af639e25e49af49` |
| Baseline | `16a1195` |
| Vercel Production | SUCCESS |
| Owner visual UAT | **נדחה במפורש** — יבוצע באתר החי בהמשך; אינו חוסם הכנת C |

היקף שפורסם:
- מרכז שירות מקצועי ב־`/admin/support` (FE בלבד · ללא Migration/RLS/Edge)
- מונים לפי מיפוי סטטוסים קיים · תצוגות כל/ציבורי/רשומים · חיפוש/סינון/מיון/pagination
- Split View / SlidePanel · שרשור + Retry ללא שינוי claim/idempotency
- בדיקת עיצוב בעלים — לא חוסמת Sprint C

## סבב C — מענה לפונים (**C1 DEPLOYED — EMAIL SENDING DISABLED — UAT PENDING**)

### פרסום מבוקר (17.12.2026)
| פריט | ערך |
|------|------|
| PR | #141 MERGED |
| Approved HEAD | `94cc2ac23deeee6d8a44109c4153c206a0b01d39` |
| Merge SHA | `e653d2585025a5770f0829d12857462224dada00` |
| מיגרציות | `20261230170000` + `20261230171000` (הוחלו) |
| Edge | `admin-reply-inquiry` v1 · `verify_jwt=true` |
| Kill switch | `support_reply_send_disabled=true` (DB) · שליחה חסומה בפועל (503) |
| שליחת מייל | **מושבתת** — ממתין לכתובת בדיקה מאושרת + Allowlist נמען לפני Kill Switch |
| C2 / D | **לא התחילו** |

מסמך אפיון: `docs/comms-audit/SPRINT_C_REPLY_DISCOVERY_HE.md`  
תוכנית פרסום/Rollback: `docs/comms-audit/release-artifacts/sprint-c1/CONTROLLED_RELEASE_ROLLBACK_PLAN_HE.md`  
סנכרון `rls_auto_enable`: `docs/comms-audit/release-artifacts/sprint-c1/RLS_AUTO_ENABLE_SYNC_HE.md`

היקף C1 שפורסם:
- מענה אישי לפניות ציבוריות במייל + היסטוריה (שליחה כבויה)
- משתמש רשום: שרשור ברירת מחדל · «שלח גם במייל» כבוי כברירת מחדל
- תבניות he/en · claim/idempotency ייעודי · Audit · ללא שינוי סטטוס אוטומטי
- Inbound / C2 / Sprint D — לא מתחילים כאן

**חסם UAT נוכחי:** אין כתובת בדיקה ייעודית מאושרת בתיעוד, ואין Allowlist נמען ב־Edge — פתיחת Kill Switch תאפשר שליחה כללית. נדרש אישור בעלים לכתובת + מנגנון בידוד לפני שליחת מייל בדיקה.

## סבב C2 — קליטת תשובות (DISCOVERY)
מסמך: `docs/comms-audit/SPRINT_C2_INBOUND_DISCOVERY_HE.md`  
אין Webhook/DNS בפרודקשן ללא אישור.

## סבב D — התראות (DISCOVERY)
מסמך: `docs/comms-audit/SPRINT_D_NOTIFICATIONS_DISCOVERY_HE.md`  
- התראות אדמין על כשלי משלוח מייל / שגיאות טכניות / פניות חדשות  
- ייבנה על אירועי משלוח/כישלון שיוגדרו ב־C + reuse של `notifications`  
- תשתית שתשרת גם חוזים/כספים/תחזוקה בהמשך

פריטים שנשמרו (לא להסיר):

1. ניהול תפקידים מאובטח ממסך האדמין — **סבב E · DONE**.
2. מניעת הסרה/השבתה של האדמין הפעיל האחרון — **סבב E · DONE**.
3. היסטוריית audit לשינויי תפקיד אדמין — **סבב E · DONE**.
4. MFA לאדמיניסטרטורים.
5. התראות אדמין על כשלי משלוח מייל / שגיאות טכניות — סבב D.
6. הודעות שגיאה ידידותיות ומדויקות למשתמש — חלקי ב־A/E/B; השלמה ב־Admin Users UX Polish.
7. שיפור ניהול פניות ושיחות תמיכה — **B DEPLOYED** · **C1 DEPLOYED (email disabled / UAT pending)**.
8. התראות פנימיות אופציונליות לפניות (מיגרציה `20261229162000` — לא הוחלה).
9. UAT Auth מלא: הרשמה, אימות מייל, התחברות, שחזור סיסמה.
10. תחזוקת credential-loader תפעולי + הקשחת DEP0190.

## Future Product Expansion — Property Management & Automation
**סטטוס:** Roadmap + Inventory בלבד · **אין קוד במסגרת C1** · השראה מ־Bspace לתיעוד עדיפויות

| # | תחום | מטרה עסקית | עדיפות | קיים בקוד (Inventory) | פערים | תלויות | שלב עתידי מוצע |
|---|------|------------|--------|------------------------|--------|--------|----------------|
| 1 | תחזוקה וקריאות שירות | ניהול תקלות ותיאום ספקים | P1 | `MaintenancePanel` ב־PropertyDetail · `unit_status=maintenance` · סינון workspace | אין מודל קריאות/SLA/סטטוסי עבודה מלא | יחידות+ספקים | Wave PM-1 |
| 2 | פורטל שוכרים | שקיפות לשוכרים ומסרים | P1 | Tenant messaging (flag) · מסמכי שוכר · כרטיס שיתוף | פורטל עצמאי לשוכר, תשלומים עצמיים | Auth+Finance flags | Wave PM-2 |
| 3 | ספקים ואנשי מקצוע | מאגר קבלנים והקצאות | P2 | אין ישות vendors ייעודית; ספקי תשלום שונים | CRM ספקים, שיוך לקריאות | תחזוקה (#1) | Wave PM-1b |
| 4 | אוטומציות חוזים/חובות/תשלומים | הפחתת עבודה ידנית | P1 | Finance ledger (flag) · חיוב שכ״ד · renew lease RPC · תשלומי ספקים | תזמון אוטומטי, תזכורות, כללי חוב | Finance ON + אישור | Wave FIN-2 |
| 5 | דוחות רווחיות ובקרה | החלטות תפוסה/תשואה | P2 | דוחות ברוקר · KPI · rent VAT/aggregates | P&L נכס, השוואות תקופתיות | Finance+Leases | Wave FIN-3 |
| 6 | קליטת חוזים ב־AI (כללי) | האצת הקמת חוזה | P2 | ראו משימה מפורטת למטה | OCR/LLM + התאמה | אבטחת מסמכים+אישור | Wave AI-1 |
| 7 | קליטת חשבוניות ב־AI | התאמת חיובים | P3 | שדות invoice ב־payments · ספקי חשבונית | חילוץ אוטומטי והתאמה לחוזה | Finance+Storage | Wave AI-2 |
| 8 | עוזר AI למנהל נכסים | סיכום משימות ותובנות | P3 | המלצות שיווק מבוססות כללים (ללא AI) | צ׳אט/סיכום מונחה הקשר | מדיניות פרטיות | Wave AI-3 |
| 9 | הרשאות ושיתוף נכסים | בידוד לקוחות + שיתוף מדויק | P1 | `property_shares` · invites · Admin Properties בסיסי | Admin drill-down · שיוך עסקי לבעלים | משימת Admin Property Mgmt קיימת | לאחר UAT B/C |
| 10 | שדרוג אתר שיווק | לידים איכותיים | P2 | Landing · contact · marketing listings · reels (flags) | SEO/תוכן/ניסויים | PR #118 נפרד · Video Studio OFF | Marketing waves |

### AI Lease Contract Import, Reconciliation & Versioning — **P1 (עדיפות גבוהה)**
**סטטוס:** Roadmap + Inventory בלבד · **אין מימוש כעת** · **אין העלאת חוזים אמיתיים ל־GitHub**  
**קהל יעד:** כל לקוח במערכת (לא רק חוזי Production קיימים)

**מטרה עסקית:** לאפשר ללקוחות להעלות חוזי שכירות קיימים, נספחים וקבצים סרוקים, לחלץ נתונים ולהתאים אותם למערכת ללא הזנה ידנית.

**היקף עתידי מתועד:**
- העלאה מרוכזת של PDF / Word / תמונות
- OCR וחילוץ נתונים באמצעות AI
- זיהוי שוכרים, נכסים, יחידות וחוזים קיימים
- חילוץ מועדי התחלה/סיום, מחירים, מע״מ, דמי ניהול, הצמדות, אופציות, ערבויות ותנאים מיוחדים
- השוואה לנתונים קיימים והצגת הבדלים
- ציון מקור נתונים, עמוד במסמך ורמת ביטחון
- אישור אנושי לפני שינוי (פרטני או מרוכז)
- ניהול גרסאות חוזים ונספחים
- שמירה על נתוני כספים ומע״מ היסטוריים
- אחסון פרטי ומאובטח · Audit · שחזור
- חיבור עתידי לאוטומציות ולהתראות

**Inventory (קיים בקוד — ללא מימוש AI):**
| שכבה | קיים |
|------|------|
| חוזים | `leases` · `LeasesPage` · `leasesService` · חידוש (`leaseRenewal*`, RPC renew/atomic finance) · מע״מ (`LeaseVatFields`, `rentVat`) |
| מסמכים/PDF | טיוטות הסכם · `generate-agreement-pdf` · `signing_links` · `SignPage` · `AgreementsPage` |
| Storage | דגל `tenant-documents` / document vault ב־`productCapabilities` · העלאות מדיה לנכסים |
| Finance | Ledger (flag) · חיוב שכ״ד · שדות invoice · ספקי תשלום |
| AI | **אין** OCR/LLM פעיל; Video Studio OFF וללא שירותי AI בתשלום |

**פערים עיקריים:** אין מודל import-job, אין OCR, אין reconciliation UI, אין versioning נספחים מול `leases`, אין ציון ביטחון/מקור עמוד.

**תלויות:** Storage מאובטח · RLS לפי בעלות נכס · מדיניות פרטיות AI · Finance flags לשימור היסטוריית מע״מ · אישור אנושי חובה.

**שלב ראשון מוצע (פיילוט):** קליטה והתאמה של **שלושה חוזים סינתטיים** בסביבה מבודדת בלבד — ללא מסמכי לקוח אמיתיים.

**נשמר במפורש (לא לבלוע בפרק זה):**
- משימה עתידית — Admin Property Management & Business Access (לעיל)
- משימה עתידית — Admin Users UX Polish (לעיל)
- MFA לאדמינים · Finance · Auth UAT · שאר פריטי הרשימה לעיל

מגבלות קבועות: לא להחליש RLS / טריגר מניעת הסלמת תפקיד; לא לערבב עם PR #118; Video Studio OFF; לא להחיל `62000` ללא אישור.
