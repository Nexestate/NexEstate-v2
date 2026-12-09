# PR #51 / `fix/signing-pdf-reliability` — Edge deploy approval (complete-signing + generate-agreement-pdf)

**Target (mandatory):** Supabase project `ynpdtbgmbunntckqmcaf` · NexEstate only · **no DB migration required for hotfix** (optional DRAFT `DRAFT_20261209130000_signing_pdf_status.sql` for pdf_generation_* columns — deploy separately if approved).

## Problem (production)

After the client signs, `complete-signing` updates `signing_links` to `signed` and stores `signature_data`. The next step builds a PDF with WinAnsi Helvetica. Hebrew in `client_name`, address, or terms throws inside pdf-lib → Edge returns 500. The UI may retry (400 already signed) and show **"שגיאה בשמירת החתימה"** although the signature **is saved** and `pdf_url` stays empty.

## What this changes (Edge only)

| Function | Change |
|----------|--------|
| `complete-signing` | Signature commit unchanged; PDF failure does not fail response; `signature_saved: true`, `pdf_status`, `can_regenerate_pdf`; idempotent 200 when already signed |
| `generate-agreement-pdf` | Safe regenerate (`forceRegenerate`); never touches signature |
| `_shared/agreement-pdf.ts` | Noto Sans Hebrew TTF + bidi-js RTL layout; immutable storage by default (no overwrite unless force) |

**Frontend** (same PR branch): `SignPage` distinguishes signature saved vs PDF pending; regenerate button calls `generate-agreement-pdf`.

## Branch / SHA

- Branch: `fix/signing-pdf-hebrew-crash` (PR #51 head)
- **Tested SHA:** `c802a8a` (2026-12-09) — `node scripts/local-signing-pdf-hebrew.mjs` → **13/13 PASS** with `supabase functions serve` on local stack
- **Sample artifact:** `docs/samples/PR51_HEBREW_SIGNED_SAMPLE.pdf` (synthetic Hebrew name/address; open for RTL/visual check)
- **Font:** Noto Sans Hebrew (SIL Open Font License 1.1); embedded via `hebrew-font-data.ts` for Edge bundle
- Deploy these paths only:
  - `supabase/functions/complete-signing/`
  - `supabase/functions/generate-agreement-pdf/`
  - `supabase/functions/_shared/agreement-pdf.ts`
  - `supabase/functions/_shared/hebrew-font-data.ts` (embedded Noto Sans Hebrew; source TTF kept under `_shared/fonts/` in repo)

## Pre-deploy backup

```bash
# List current deployed versions in Dashboard → Edge Functions → complete-signing / generate-agreement-pdf
# Or CLI (with project ref confirmed):
supabase functions download complete-signing --project-ref ynpdtbgmbunntckqmcaf
supabase functions download generate-agreement-pdf --project-ref ynpdtbgmbunntckqmcaf
```

Save downloaded folders outside the repo before deploy.

## Deploy commands (owner runs after approval)

```bash
cd NexEstate-v2
supabase link --project-ref ynpdtbgmbunntckqmcaf   # verify ref
supabase functions deploy complete-signing --project-ref ynpdtbgmbunntckqmcaf
supabase functions deploy generate-agreement-pdf --project-ref ynpdtbgmbunntckqmcaf
```

## Stop conditions (do not continue if)

- Project ref ≠ `ynpdtbgmbunntckqmcaf`
- Deploy would run `db push` or migrations without separate approval
- `signed-contracts` bucket missing (PDF upload will fail — fix Storage first)

## Post-deploy smoke (production, one test link only — no real PII)

1. Open an existing **unsigned** test signing link (owner-provided).
2. Sign with Hebrew name; expect success message **without** signing error.
3. Response JSON includes `signature_saved: true`; `pdf_status` is `ready` or `failed` (not ambiguous).
4. If `ready`, download PDF — Hebrew labels readable RTL.
5. Call regenerate on a signed link without re-signing — PDF refreshes; `status` remains `signed`.

## Rollback

Redeploy previous Edge bundles from backup (step above). **Do not** delete `signing_links` or change `signature_data`. Signed rows without PDF can be recovered via `generate-agreement-pdf` after rollback-forward.

## Prod read-only audit (when MCP/SQL available)

```sql
SELECT count(*) FILTER (WHERE status = 'signed') AS signed_total,
       count(*) FILTER (WHERE status = 'signed' AND coalesce(pdf_url,'') = '') AS signed_no_pdf
FROM signing_links;
```

Use results to prioritize regenerate outreach; **no automatic backfill** without owner approval.

## Tests (local — run before deploy)

```bash
# Apply optional DRAFT locally:
Get-Content supabase/migrations/DRAFT_20261209130000_signing_pdf_status.sql -Raw | docker exec -i supabase_db_nexestate-v2 psql -U postgres -d postgres

# Edge serve (hot reload):
npx supabase functions serve --no-verify-jwt

node scripts/local-signing-pdf-hebrew.mjs
```

Expected: all checks PASS (Hebrew sign, pdf ready, duplicate 200, regenerate, signature unchanged).

## Hotfix vs full Hebrew PDF

| Layer | Solves |
|-------|--------|
| **Hotfix (already on branch)** | Wrong failure message when signature saved; PDF crash no longer fails signing |
| **This PR (Hebrew)** | Readable Hebrew + RTL in PDF via embedded font + bidi |
| **Future** | Official tax documents via accounting provider — out of scope |

## חבילת אישור סופית (מקומי — ללא פריסה)

| פריט | ערך |
|------|-----|
| ענף | `fix/signing-pdf-hebrew-crash` (PR #51) |
| SHA קוד שנבדק (13/13) | `c802a8a` |
| SHA חבילה (דוגמת PDF + doc) | `bf7a0d7` — deploy **קוד** מ-`c802a8a` או מאוחר יותר על אותו ענף, לא מ-`feat/finance-ledger-local` |
| Edge bundle (מקור repo, לפני Deno resolve) | ~**95 KB** — `hebrew-font-data.ts` (~36 KB) + `agreement-pdf.ts` + שתי פונקציות; בזמן ריצה מתווספים `pdf-lib` + `fontkit` + `bidi-js` (גודל סופי ב-Dashboard אחרי deploy) |
| תלות #36 / #37 | **אין חובה** לפריסת Edge — חתימה + PDF עובדים על סכימה קיימת. עמודות `pdf_generation_*` (#36) משפרות UX בלבד. כספת שוכר (#37) נפרדת. |
| פרויקט יעד | `ynpdtbgmbunntckqmcaf` בלבד |
| סטטוס פריסה | **לא בוצעה** — ממתין לאישור מפורש |

### תחום פריסה (Edge בלבד)

- `complete-signing`
- `generate-agreement-pdf`
- תלויות משותפות: `supabase/functions/_shared/agreement-pdf.ts`, `hebrew-font-data.ts`, `fonts/NotoSansHebrew-Regular.ttf`

### מיגרציית DB

אופציונלי — `DRAFT_20261209130000_signing_pdf_status.sql`. **לא חובה** ל-hotfix; לפרוס בנפרד רק אם מאושר.

### בדיקות מקומיות (חובה לפני פריסה)

1. `npx supabase functions serve --no-verify-jwt` (טרמינל נפרד — לא לחכות לסיום).
2. `node scripts/local-signing-pdf-hebrew.mjs` — **13/13 PASS**.
3. חתימה חוזרת → 200 + `already_signed`, חתימה ללא שינוי.
4. כשל PDF → `signature_saved: true`, `pdf_status: failed`.

### פקודות פריסה (רק לאחר אישור)

```bash
npx supabase functions deploy complete-signing --project-ref ynpdtbgmbunntckqmcaf
npx supabase functions deploy generate-agreement-pdf --project-ref ynpdtbgmbunntckqmcaf
```

### PR

[#51](https://github.com/Nexestate/NexEstate-v2/pull/51) — לעדכן בסיס ל-`fix/signing-pdf-reliability` @ `a9ce1b9` לפני merge/פריסה.

### Edge bundle (משוער, לאחר שילוב הגופן)

| רכיב | גודל |
|------|------|
| `hebrew-font-data.ts` (Noto Sans Hebrew מוטמע) | ~36 KB מקור (שורה אחת base64) |
| `agreement-pdf.ts` + `fontkit` + `bidi-js` | תלוי rollup בפריסה; בדוק ב-Dashboard אחרי deploy |
| `complete-signing` / `generate-agreement-pdf` entry | פונקציות קיימות + shared |

**בדיקה מקומית:** `node scripts/local-signing-pdf-hebrew.mjs` + פתיחת PDF מ-`test-results/` / Storage מקומי — עברית קריאה, RTL בכותרות ושמות.

### חתימה כפולה / חסר PDF

- חתימה חוזרת: `already_signed` + HTTP 200, `signature_data` ללא שינוי.
- חתום ללא PDF: `pdf_status: failed` או `ready` לאחר regenerate; שחזור דרך `generate-agreement-pdf` (לא משנה חתימה).

### תלויות משיקול

- [#36](https://github.com/Nexestate/NexEstate-v2/pull/36) — Auth מחמיר (אין שינוי Auth בפריסה זו).
- [#37](https://github.com/Nexestate/NexEstate-v2/pull/37) — כספת מסמכים / שמירת PDF חתום (מומלץ לשלב לפני הפניה ללקוחות לקישורי חתימה בקנה מידה).