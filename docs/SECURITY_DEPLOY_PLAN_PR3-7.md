# תוכנית פריסה — PRs אבטחה #3–#7

**יעד:** Supabase `ynpdtbgmbunntckqmcaf` · Vercel `nexestate_v2` · https://www.nexestate.co  
**מדיניות:** אין שינוי DB / Auth / RLS / Edge / Storage בפרוד **ללא אישור בעלים מפורש**.

## סטטוס הכנה (2026-12-07)

| PR | ענף | CI Vercel | בדיקות מקומיות | מוכן לקוד |
|----|-----|-----------|----------------|-----------|
| #3 notify-share | `phase-0.5b.2/pr-b-notify-share` | **PASS** (לאחר merge main + vitest/config) | 59 Vitest | כן — **Edge deploy ממתין אישור** |
| #4 role guard | כפיל מיגרציה | OK | — | **לא למזג** — השתמש ב־#7 |
| #5 signing RPC | `phase-0.5b.2/pr-e-rpc-signing` | OK | SQL tests מקומיים | ממתין אישור migration |
| #6 schema baseline | `phase-0.5b.2/pr-c-schema-baseline` | OK | docs | draft / read-only |
| #7 profiles.role | `phase-0.5b.2/pr-d-profiles-role-guard` | OK | `supabase/tests/local_profile_role_bootstrap.sql` | ממתין אישור migration |

## גיבוי לפני כל שינוי DB

1. Supabase Dashboard → Database → **Backups** — וידוא snapshot יומי עדכני.
2. ייצוא סכימה: `supabase db dump --schema-only` (מקומי מול `ynpdtbgmbunntckqmcaf` אחרי `supabase link`).
3. תיעוד מצב: מספר שורות ב־`profiles`, `signing_links`, `property_shares` (read-only SQL).

## סדר הפעלה מומלץ (אחרי אישור)

1. **PR #7** — migration `profiles.role` bootstrap + בדיקת הרשאות (staging אם קיים, אחרת חלון תחזוקה).
2. **PR #5** — RPC signing hardening (תלוי בסכימה).
3. **PR #3** — `supabase functions deploy notify-share` ל־`ynpdtbgmbunntckqmcaf` בלבד; אימות `notify-share` עם token בדיקה.
4. **PR #6** — תיעוד baseline בלבד (ללא deploy הרסני).
5. **סגירת #4** ללא מיזוג.

## Rollback

| שכבה | פעולה |
|------|--------|
| Edge `notify-share` | פריסת גרסה קודמת מ־`main` לפני המיזוג או rollback ב־Supabase Functions |
| Migrations | שחזור מ־backup + migration הפוכה **רק** אם הוכנה מראש; אחרת restore point |
| Frontend | Revert commit ב־`main` + Vercel redeploy |

## בדיקות לאחר פריסה (checklist)

- [ ] שיתוף נכס — מייל notify-share (sandbox Resend)
- [ ] הרשמה — role לא ניתן להרמה ידנית מ־client
- [ ] signing RPC — קישור חתימה ציבורי `/sign/:token`
- [ ] RLS — משתמש A לא רואה נתוני B
- [ ] VAT regression — Vitest + ידני 1/10/24

## חסימות פעילות

- MCP Supabase: audit כפילויות שוכרים בפרוד — **BLOCKED** (OAuth) — לא עוצר פיתוח UI.