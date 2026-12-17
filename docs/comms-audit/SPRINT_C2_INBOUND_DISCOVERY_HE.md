# Sprint C2 — קליטת תשובות מייל (Discovery)

**סטטוס:** Dev scaffold (`feature/c2-inbound-email-scaffold` · PR **#149**) · **אין Webhook בפרודקשן · אין שינוי DNS ללא אישור**  

### RELEASE_HOLD (חבילת אישור בעלים)
- **Edge `support-inbound-email` נשאר מחוץ לפרודקשן** עד אישור מרוכז (DNS/MX · `RESEND_*` signing secret · deploy ל־`ynpdtbgmbunntckqmcaf` בלבד).
- מיזוג PR #149 ל־`main` מותר לקוד/בדיקות מקומיות; **אין** `supabase functions deploy` · אין Secrets · אין הרמת webhook ב־Resend.
- SQL ב־`migrations-held/` ו־`support_inbound_ingest_disabled=true` ב־held SQL — לא להעביר ל־`migrations/` ללא gate.
- QA מקומי: `node scripts/local-c2-inbound-mock-qa.mjs` (+ אופציונלי HTTP: `local-c2-inbound-edge-http.mjs`).
**תלויות:** C1 Edge+טבלאות יציבים · UAT send אינו חוסם אפיון  
**יעד:** שיוך תשובות נכנסות לפנייה/שרשור עם אבטחה מלאה

## מטרה
לאפשר ללקוח לענות למייל מענה צוות, והתשובה תופיע בשרשור התמיכה — ללא לולאות, ללא spoofing, ללא כפילויות.

## אפשרויות ספק (לבחירה באישור)
| אפשרות | יתרון | חיסרון |
|--------|--------|--------|
| Resend Inbound + webhook | כבר בשימוש ב־outbound | DNS MX / domain setup |
| ספק Inbound אחר | גמישות | אינטגרציה חדשה + עלות אפשרית |

## ארכיטקטורה מוצעת (טיוטה)
1. Edge `support-inbound-email` (verify_jwt=false + **חתימת webhook חובה**, fail-closed).  
2. אימות חתימה (Resend signing secret) לפני כל עיבוד.  
3. חילוץ `In-Reply-To` / `References` / `+tag` בכתובת לשיוך `support_outbound_replies.id` או inquiry id.  
4. טבלה `support_inbound_messages` (idempotency_key = provider event id).  
5. כתיבת הודעה לשרשור מתאים (public inquiry / registered ticket).  
6. סטטוס מסירה אמיתי נפרד מ־`sent_to_provider`.  
7. קבצים מצורפים → Storage פרטי + סריקת סוג/גודל · לא לבסיס נתונים.  
8. הגנות: rate limit · deny autoforward loops · strip tracking noise · spam heuristics.  
9. Audit + התראת D על inbound חדש / כשל אימות.

## מה לא לממש מחדש
- לא לגעת ב־claim keys של Sprint A (`nexestate-inq-*`).  
- לא לשנות `notify-public-inquiry`.  
- לא להפעיל שליחה כללית.

## מימוש Dev (ענף scaffold — לא בפרודקשן)

| רכיב | מיקום |
|------|--------|
| חתימת Svix (Resend) fail-closed | `src/lib/supportInbound/webhookSignature.ts` |
| שיוך `In-Reply-To` / `References` / `+reply.<uuid>` | `src/lib/supportInbound/threadMatching.ts` |
| מניעת לולאות (auto-reply / mailer-daemon) | `src/lib/supportInbound/loopPrevention.ts` |
| Replay + dedupe (in-memory stub) | `src/lib/supportInbound/replayProtection.ts` |
| אימות שולח מול נמען ידוע | `src/lib/supportInbound/senderMatch.ts` |
| unmatched / quarantine | `src/lib/supportInbound/unmatchedHandling.ts` |
| סניטיזציה HTML | `src/lib/supportInbound/htmlSanitize.ts` |
| קבצים מצורפים (מטא-דאטה בלבד) | `src/lib/supportInbound/attachments.ts` |
| Audit hooks (לוג JSON) | `src/lib/supportInbound/auditHooks.ts` |
| Hook עתידי למרכז התראות | `src/lib/supportInbound/notificationHook.ts` |
| Pipeline scaffold | `src/lib/supportInbound/processInboundEmail.ts` |
| סדר Edge (חתימה לפני JSON) | `src/lib/supportInbound/ingressPipeline.ts` |
| Kill-switch ingest (ברירת מחדל חסום) | `src/lib/supportInbound/inboundKillSwitch.ts` |
| Edge stub (ללא שליחה, ללא DB) | `supabase/functions/support-inbound-email/index.ts` |
| `verify_jwt=false` + חתימה חובה | `supabase/config.toml` → `[functions.support-inbound-email]` |
| SQL held (לא ב־`migrations/`) | `supabase/migrations-held/20261217190000_c2_support_inbound_messages_held.sql` |
| SQL ארכיון branch-only | `docs/comms-audit/release-artifacts/c2/support_inbound_messages_BRANCH_ONLY.sql` |
| QA מקומי | `npm test -- src/lib/supportInbound` · `node scripts/local-c2-inbound-mock-qa.mjs` |
| HTTP Edge מקומי (אופציונלי) | `node scripts/local-c2-inbound-edge-http.mjs` |

### דיאגרמת שיוך (טיוטה)

```mermaid
sequenceDiagram
  participant R as Resend Inbound
  participant E as Edge support-inbound-email
  participant M as threadMatching
  R->>E: POST + Svix headers
  E->>E: verifySvixWebhookSignature
  alt invalid/missing sig
    E-->>R: 401/503 fail-closed
  else duplicate svix-id
    E-->>R: 200 duplicate_event
  else loop risk
    E-->>R: 200 dropped_loop_risk
  else ok stub
    E->>M: plus-tag / In-Reply-To
    M-->>E: outbound_reply | public_inquiry | unmatched
    E-->>R: 200 accepted_stub
  end
```

**הערות:** dedupe בזיכרון ב־stub בלבד; בפרודקשן `support_inbound_messages.idempotency_key`. לא נגענו ב־`admin-reply-inquiry` / kill switch. יעד Supabase: `ynpdtbgmbunntckqmcaf` בלבד בעת deploy עתידי.

## קריטריוני קבלה לשלב Dev
- [x] Spec + דיאגרמת שיוך (טיוטה למעלה)  
- [x] Local mock webhook suite (vitest + `scripts/local-c2-inbound-mock-qa.mjs`)  
- [x] Migration held draft (`supabase/migrations-held/…` — לא מוחל אוטומטית)  
- [x] `tsc -b` — `src/**/*.test.ts` excluded מ־`tsconfig.app.json`  
- [ ] PR ממוקד · אין deploy prod (לאחר merge)  

## חסמים ל־Production
אישור DNS/MX · Secret חתימה · Edge deploy · מדיניות קבצים מצורפים.
