# סקירת אבטחה — WP-C2 Inbound Email (PR #149)

| שדה | ערך |
|-----|-----|
| **תאריך סקירה** | 2026-12-18 |
| **תאריך AFTER-FIX** | 2026-12-18 |
| **ענף / worktree** | `feature/c2-inbound-email-scaffold` · `C:\Users\User\nx-c2-inbound-email` |
| **PR** | [#149](https://github.com/Nexestate/NexEstate-v2/pull/149) — **HOLD** (לא למזוג / לא לפרוס) |
| **יעד Supabase (בלבד)** | `ynpdtbgmbunntckqmcaf` · NexEstate Production |
| **היקף סקירה** | קוד בענף + `migrations-held/` — **ללא** deploy, webhook, secrets, או SQL בפרוד |
| **פסק דין אחרי תיקון קוד** | ממצאי הסקירה **תוקנו בקוד ובבדיקות מקומיות**. **לא מוכן להפעלת Production** עד apply SQL held + Edge deploy + UAT — כל אלה נשארים HOLD |

**הערת מדיניות:** **C1** (`support_reply_send_disabled`) נשאר **`true`** — לא שונה. C2 ingest kill-switch נשאר **fail-closed**.

---

## AFTER-FIX — סטטוס ממצאים

תיקון בוצע **בקוד ו-vitest מקומי בלבד**. לא בוצע: Edge deploy, רישום webhook, שליחת מייל, שינוי secrets, apply SQL לפרוד, merge ל-PR #149.

### קריטי

| # | נושא | סטטוס AFTER-FIX | מה תוקן בקוד | מה נשאר HOLD |
|---|------|-----------------|---------------|--------------|
| C1 | Replay / idempotency | **תוקן בקוד** | `durableStore.ts` + Edge: INSERT ל-`support_inbound_messages` עם `idempotency_key=svix-id` ו-`UNIQUE (provider, provider_event_id)` **לפני** עיבוד עסקי. טבלה חסרה / שגיאת כתיבה → **503** `replay_store_unavailable` — **אין** נפילה ל-in-memory. `createBoundedReplayStore` נשאר לבדיקות יחידה בלבד. | SQL held **לא** הוחל על `ynpdtbgmbunntckqmcaf`. עד apply, Edge ייכשל סגור אם יופעל בטעות. |
| C2 | אימות שולח fail-open | **תוקן בקוד** | `validateInboundSender`: חסר context → `sender_context_missing` (לא skipped). `resolveInboundRouting` שולח ל-quarantine. Edge טוען context ב-service_role מ-`support_outbound_replies` / `public_site_inquiries`. | טבלאות/שורות אמיתיות בפרוד לא נבדקו מול webhook חי. |
| C3 | אין נתיב persist | **תוקן בקוד** | אחרי claim: השלמת שורה (`complete`) עם מיפוי inquiry/reply/ticket, quarantine, גוף מסונן, attachment metadata. כשל persist → **503** `persist_failed` (לא טוענים הצלחה). | הטבלה לא קיימת בפרוד עד apply held. אין כתיבת `support_ticket_messages` (אין מחבר משתמש/מייל יוצא). |
| C4 | Kill-switch Edge חלקי | **תוקן בקוד** | Edge קורא `support_runtime_flags.support_inbound_ingest_disabled` ב-service_role. שגיאת DB / שורה חסרה → ingest כבוי. env `SUPPORT_INBOUND_INGEST_DISABLED=true` חוסם תמיד; env `false` **לא** עוקף DB. יושר לדפוס C1. | דגל held / apply לא בוצע. ברירת מחדל נשארת כבויה. |
| C5 | `verify_jwt=false` | **הוקשח בקוד; שכבות תשתית HOLD** | `verify_jwt=false` נשאר (חובה ל-Resend). חתימת Svix **לפני** parse. נוספה מגבלת גוף 1MiB (413). תגובות מינימליות, בלי CORS `*`. | Rate limit / WAF / רוטציית סוד / ניטור 401/503 — HOLD תפעולי, לא בוצע deploy. |

### בינוני

| # | נושא | סטטוס AFTER-FIX | הערה HOLD |
|---|------|-----------------|-----------|
| M1 | PII בתגובת HTTP | **תוקן** — `{ ok, outcome, eventId }` בלבד | — |
| M2 | PII בלוגים | **תוקן** — redaction של subject/body/email ב-audit JSON | Retention בלוגי Edge — HOLD תפעולי |
| M3 | סניטיזציית HTML | **תוקן** — הסרת בלוקים/תגיות מסוכנים + כל התגיות; העדפת text; `bodyHtml=null` | DOMPurify ב-Admin UI עתידי — HOLD מוצר |
| M4 | מיפוי ticket | **תוקן בקוד** — inquiry/reply קיימים → מיפוי; אחרת quarantine `ticket_unmapped`. לא נוצרים tickets חדשים | נוהל quarantine אנושי — HOLD |
| M5 | CORS `*` | **תוקן** — webhook בלי כותרות CORS | — |
| M6 | קבצים מצורפים | **תוקן** — metadata בלבד, whitelist סוגים, מגבלת גודל/כמות, בלי אחסון/הרצה | Virus scan + bucket מבודד — HOLD לפני accept קבצים |
| M7 | התראות quarantine / חתימה | **תוקן כ-hook פנימי** — payload בלי PII, בלי שליחת מייל | חיבור למרכז התראות D — HOLD |
| M8 | Stale events | **תועד** — ראו מדיניות למטה | — |

### מדיניות Stale events

1. חתימת Svix דוחה skew מעל ±300 שניות → **401**.
2. אירוע עם timestamp חתום ישן מ-**24 שעות** → **200** `stale_event` (הספק לא ינסה לנצח; אין עיבוד עסקי).
3. כפילות `svix-id` אחרי claim מוצלח → **200** `duplicate_event`.
4. כשל store/persist → **503** כדי לאפשר retry של הספק; אין fallback לזיכרון.

### אימות מקומי AFTER-FIX

- `npx vitest run src/lib/supportInbound` — כולל: כפילות concurrent של svix-id, replay אחרי restart מדומה (store עמיד), חתימה שגויה, secret חסר, גוף oversized, quarantine על sender mismatch, fail-closed כש-store לא זמין, persist fail.
- `node scripts/local-c2-inbound-edge-http.test.mjs`

### HOLD שנותר לפני enablement בפרוד (`ynpdtbgmbunntckqmcaf`)

1. **לא** למזוג PR #149.
2. **לא** deploy Edge / רישום webhook / MX / secrets.
3. **לא** apply `supabase/migrations-held/20261217190000_c2_support_inbound_messages_held.sql`.
4. להשאיר `support_inbound_ingest_disabled=true` ו-`support_reply_send_disabled=true`.
5. אחרי שער בעלים: apply SQL + אימות RLS/grants, Edge deploy, UAT, ואז רק אז כיבוי kill-switch.

**מוכן ל-Production?** **לא** — הקוד סוגר את ממצאי הסקירה; התשתית נשארת HOLD.

---

## ממצאים מקוריים (לפני תיקון) — ארכיון

הסעיפים הבאים מתעדים את מצב הסקירה **לפני** תיקון הקוד ב-2026-12-18.

## תקציר מנהלים (לפני תיקון)

הענף הגדיר pipeline ingress ל־Edge Function `support-inbound-email`: **אימות חתימת Svix לפני כל דבר אחר**, אחריו kill-switch, replay guard, parse JSON, ועיבוד scaffold ללא כתיבה ל־DB. עבור Production חסרו: idempotency עמיד, אימות שולח מול DB, שיוך לטיקטים, הקשחת פרטיות, וקריאת kill-switch מ־`support_runtime_flags`.

**Replay / dedupe בפרוד אז:** in-memory בלבד (`createBoundedReplayStore`).

## ארכיטקטורת Ingress (לפני תיקון)

1. `verify_signature`
2. `kill_switch` — env + `dbRowMissing: true`
3. `replay_guard` — in-memory
4. `parse_json`
5. `process_scaffold`

`verify_jwt = false` — נשאר גם אחרי התיקון; ההגנה היא חתימת webhook.

## ממצאים קריטיים מקוריים

| # | נושא | ממצא |
|---|------|------|
| C1 | Replay | store גלובלי in-memory, מקסימום 2000, בלי INSERT |
| C2 | שולח | `no_context` → skipped → matched |
| C3 | Persist | scaffold בלי DB |
| C4 | Kill-switch | Edge לא קרא דגל DB |
| C5 | verify_jwt=false | תלות מלאה בסוד + חתימה |

## ממצאים בינוניים מקוריים

PII בתגובה ובלוג, HTML regex, אין מיפוי ticket, CORS `*`, attachments scaffold, התראות כבויות, stale לא מתועד.

**Replay עמיד אחרי תיקון קוד?** כן בנתיב Edge — מותנה בטבלת `support_inbound_messages` (held, לא applied).  
**מוכן ל־Production?** **לא**.
