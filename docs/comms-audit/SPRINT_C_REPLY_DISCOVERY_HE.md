# Sprint C — Discovery & Planning: מענה אישי לפניות

**סטטוס:** אפיון בלבד · **אין מימוש ללא אישור מפורש**  
**תאריך:** 17.12.2026  
**תלוי ב:** Sprint B DEPLOYED (`abfa027`) · Sprint A Retry COMPLETED  
**יעד:** Nexestate/NexEstate-v2 · Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`

---

## 1. מטרה

לאפשר למנהלים מורשים להשיב לפניות מתוך `/admin/support`:

| מקור | ערוץ מענה ראשי | ערוץ משני |
|------|----------------|-----------|
| פנייה ציבורית (`public_site_inquiries`) | מייל לפונה (Resend) | שמירה בשרשור/לוג מערכת |
| כרטיס תמיכה רשום (`support_tickets`) | שרשור פנימי קיים | אופציית משלוח מייל לכתובת המשתמש |

בנוסף: היסטוריית התכתבות מלאה, תבניות, מיתוג he/en, סטטוסי משלוח אמיתיים, מניעת כפילות, Retry בטוח, Audit, טיפול בכשל חלקי, והכנה ל־Sprint D.

---

## 2. עקרונות שאינם ניתנים למשא ומתן

1. **אין פגיעה** ב־`notify-public-inquiry` (אישור קבלה אוטומטי + claim/idempotency של סבב A).
2. **אין שימוש ב־service_role בצד הלקוח.**
3. **אין הרחבת הרשאות** מעבר ל־admin/superadmin (+ Owner Principal gates כנדרש).
4. **הפרדת מקורות נשמרת** — אין איחוד טבלאות public/registered.
5. **אין שליחה כפולה** — idempotency + claim atomic כמו בדפוס A.
6. **אין כפתורים מטעים** לפני שהמשלוח מחובר באמת.
7. **אין נגיעה** ב־PR #118 · `62000` · Video Studio · Property Mgmt / Users Polish במסגרת C.

---

## 3. תשתית Resend קיימת (לשימוש חוזר)

| רכיב | מיקום | שימוש מוצע ב־C |
|------|--------|----------------|
| `sendResendEmail` | `supabase/functions/_shared/resend.ts` | שליחת תשובות צוות + Idempotency-Key |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Secrets קיימים | ללא Secrets חדשים אלא אם נדרש דומיין/from ייעודי לתמיכה |
| `notify-public-inquiry` | Edge v3 | **לא לשנות** לוגיקת אישור קבלה / claim visitor+admin |
| `send-email`, `notify-share`, signing, tenant | Edge אחרים | דפוס HTML/from בלבד — לא לערבב תורים |

**המלצה:** Edge חדש ייעודי, למשל `admin-reply-inquiry`, במקום להרחיב את `notify-public-inquiry`, כדי:

- להפריד תשובת צוות מאישור קבלה אוטומטי
- לשמור claim keys נפרדים (`reply_visitor` vs `visitor`/`admin` הקיימים)
- למנוע רגרסיה ל־A

---

## 4. ארכיטקטורה מוצעת

```
[Admin Support UI — detail panel]
        │  (JWT admin only)
        ▼
[RPC: admin_create_support_reply / append thread]
        │  persists body + template_id + locale
        ▼
[Edge: admin-reply-inquiry]
        │  verify admin JWT
        │  claim reply slot (atomic)
        │  render branded HTML (he|en)
        │  sendResendEmail(+ Idempotency-Key)
        │  finalize status
        ▼
[Resend] ──webhook (אופציונלי ב־C או D)──► delivery events
        │
        ▼
[Audit log + optional in-app notification hooks for D]
```

### זרימות

**A. פנייה ציבורית**

1. מנהל כותב תשובה / בוחר תבנית בפאנל (אזור שמור מ־B).
2. RPC שומר רשומת `support_outbound_replies` (או טבלה מקבילה) בסטטוס `queued`.
3. Edge טוען claim → שולח Resend → מעדכן `sent_to_provider` / `failed`.
4. ההודעה מוצגת בהיסטוריה כ־«צוות → מייל».

**B. כרטיס רשום**

1. ברירת מחדל: `append_support_ticket_message` (קיים) — ללא מייל.
2. אופציה: «שלח גם במייל» → אותה טבלת outbound + Edge, עם `ticket_id` + `user_email`.
3. השרשור הפנימי נשאר מקור האמת ל־in-app; המייל הוא עותק ממותג.

**C. קבלת תשובות לקוח במייל (הערכה — Phase C2 / אופציונלי)**

| אפשרות | יתרון | חיסרון |
|--------|--------|--------|
| Resend Inbound / webhook + `In-Reply-To` | שרשור אמיתי בתיבה | תשתית דומיין + מיפוי Message-ID; מורכב |
| קישור מאובטח «השב בפורטל» במייל | פשוט יותר, RLS קיים | לא תשובה חופשית מ־Gmail |
| לא ב־C1 | מפחית סיכון | דחייה ל־C2 |

**המלצת אפיון ל־C1:** קישור מאובטח / המשך שרשור בפורטל למשתמשים רשומים; לציבוריים — תשובת צוות חד־כיוונית + אפשרות «השיבו למייל זה» כטקסט בלבד **ללא** ingest אוטומטי עד C2.

---

## 5. שינויי מסד נתונים (מוצע — לא להחיל כעת)

### 5.1 טבלה חדשה `support_outbound_replies`

| עמודה | תיאור |
|--------|--------|
| `id` uuid PK | |
| `source` text check (`public` \| `registered`) | מזהה מקור חד־משמעי |
| `inquiry_id` uuid null FK | לפניות ציבוריות |
| `ticket_id` uuid null FK | לכרטיסים |
| `author_id` uuid | המנהל השולח |
| `body_text` text | תוכן גולמי |
| `body_html` text null | אחרי render |
| `locale` text (`he` \| `en`) | |
| `template_id` uuid null | |
| `provider` text default `resend` | |
| `provider_message_id` text null | |
| `idempotency_key` text unique | |
| `delivery_status` text | `queued` \| `sending` \| `sent_to_provider` \| `failed` \| `skipped_*` |
| `claim_token` uuid null | דפוס A |
| `claimed_at` timestamptz null | |
| `error_code` text null | |
| `created_at` / `updated_at` | |

אילוץ: בדיוק אחד מ־`inquiry_id` / `ticket_id` לפי `source`.

### 5.2 טבלת תבניות `support_reply_templates`

- `id`, `slug`, `locale`, `subject_template`, `body_template`, `is_active`, `updated_by`
- תוכן עם placeholders: `{{name}}`, `{{ticket_ref}}`, `{{brand}}`

### 5.3 הרחבות אופציונליות

- עמודות `last_staff_reply_at` על inquiry/ticket (denormalized) — לשיפור מיון בלבד
- **אין** שינוי משמעות סטטוסי `new/reviewed/closed` או `open/in_progress/resolved` אלא אם יאושר במפורש (למשל auto `reviewed` אחרי תשובה ראשונה)

### 5.4 RLS / RPCs

- RLS: אין SELECT ל־anon; authenticated רק דרך `is_admin()`
- RPCs SECURITY DEFINER עם בדיקת `is_admin()` (+ audit insert)
- Claim/finalize ל־reply בדומה ל־`claim_public_inquiry_email_slot` — **namespace נפרד**, לא לדרוס ערוצי A

### 5.5 Audit

- טבלה קיימת של Sprint E (`admin_action_audit` או מקבילה) — פעולות: `support_reply_send`, `support_reply_retry`, `support_template_update`
- שדות: actor, target source/id, outcome, provider id

---

## 6. Edge Functions

| פונקציה | פעולה ב־C |
|---------|-----------|
| `admin-reply-inquiry` **(חדש)** | שליחת תשובת צוות + claim/finalize |
| `notify-public-inquiry` | **ללא שינוי** |
| `send-email` | לא להרחיב ללוגיקת תמיכה (כללי מדי) |
| Webhook `resend-delivery` (אופציונלי) | עדכון `bounced`/`delivered` — יכול להידחות ל־D |

**אבטחת Edge:** `verify_jwt = true` · בדיקת admin בשרת · אין חשיפת API key ללקוח · rate limit per actor.

---

## 7. ממשק משתמש (על בסיס פאנל B)

אזור שמור ב־`SupportDetailPanel` (`data-support-extensible="c-d"`):

1. **היסטוריית התכתבות** — מיזוג תצוגתי של: הודעת מקור + שרשור ticket + outbound replies (לפי זמן).
2. **עורך תשובה** — טקסט + בחירת תבנית + שפת מייל (he/en) + תצוגה מקדימה.
3. **שלח** — נעילת כפתור, flash ברור (דפוס B), ללא reload מלא.
4. **סטטוס משלוח** — תוויות בעברית כמו ב־A (`הועבר לשליחה` / `נכשל`) — לא jargon גולמי.
5. **Retry** — רק כש־`shouldShowReplyRetry`; אותן הגנות uncertain/stale כמו A.
6. **פרטים טכניים** — מזהים/provider id מכווצים (כמו B).

אין כפתורי D (התראות) ב־C.

---

## 8. מיתוג ושפות

- תבניות HTML ייעודיות לתמיכה: לוגו, צבעי מערכת, RTL ל־he, LTR ל־en
- נושא + גוף לפי `locale` שנבחר בממשק (לא ערבוב)
- חתימת צוות: שם מנהל / «צוות NexEstate» + קישור לאתר
- הבחנה ויזואלית במייל בין «אישור קבלה אוטומטי» ל«תשובת צוות»

---

## 9. סיכונים

| סיכון | הפחתה |
|--------|--------|
| רגרסיה ל־Retry של A | Edge נפרד; בדיקות regression ל־claim visitor/admin |
| שליחה כפולה | Idempotency-Key + claim_token + UI lock |
| כשל חלקי (נשמר DB, נכשל Resend) | סטטוס `failed` + Retry; אין סימון הצלחה כוזב |
| דליפת פניות | RLS + admin-only RPC; בדיקות anon/broker |
| Inbound email מורכב | נדחה ל־C2 |
| דומיין Resend לא מאומת | שימוש ב־`RESEND_FROM_EMAIL` קיים; הודעת כשל ידידותית |
| נפח תבניות / XSS ב־HTML | sanitize בשרת; templates מאושרות בלבד |

---

## 10. תוכנית QA (למימוש עתידי)

### 10.1 מקומי / Demo
- תשובה לציבורי + לרשום (שרשור בלבד / שרשור+מייל)
- תבניות he/en · preview · RTL/LTR · Dark/Light · Mobile
- כשל מדומה של Resend → flash error · Retry · אין כפילות
- Broker/Buyer/Banned נחסמים

### 10.2 Isolated backend
- ACL: anon/authenticated לא-admin לא שולחים
- Claim concurrency (דפוס סקריפטי A)
- Idempotency replay מחזיר אותו outcome בלי send שני

### 10.3 Production (לאחר אישור פרסום C)
- Smoke RO בלבד לפני הפעלת שליחות אמיתיות
- UAT עם כתובת בדיקה ייעודית — **לא** על לקוחות אמיתיים בשלב ראשון
- אין Retry על פניות פרודקשן ללא אישור

### 10.4 רגרסיה חובה
- Sprint A notify + retry
- Sprint B Support Center UX
- Sprint E Owner / ban gates

---

## 11. פאזות מוצעות למימוש (לאחר אישור)

| פאזה | תוכן | Migration? |
|------|------|------------|
| **C1** | Outbound replies + Edge + UI בסיסי + audit + templates מינימליים | כן (טבלאות חדשות) |
| **C2** | Inbound / portal reply links · webhooks delivery | כן חלקי |
| **C3** | שיפור תבניות/מיתוג מתקדם · חיבור מלא ל־D | לפי צורך |

**המלצה להתחיל ב־C1 בלבד** אחרי אישור אפיון זה.

---

## 12. תלויות ל־Sprint D

C חייב לכתוב אירועים נקיים ש־D יוכל לצרוך:

- `reply_failed` / `reply_sent_to_provider` / `claim_uncertain`
- ללא בניית UI התראות ב־C

---

## 13. החלטות לאישור בעלים לפני מימוש

1. Edge נפרד `admin-reply-inquiry` — כן/לא?
2. האם תשובה ראשונה לציבורי משנה סטטוס אוטומטית ל־`reviewed`?
3. האם C1 כולל «שלח גם במייל» לכרטיסים רשומים, או שרשור בלבד?
4. Inbound אוטומטי — לדחות ל־C2?
5. האם נדרש `RESEND_FROM_EMAIL` ייעודי לתמיכה (`support@…`)?

---

**עצירה:** אין להתחיל קוד / Migration / Edge deploy לסבב C עד אישור מפורש של אפיון זה.
