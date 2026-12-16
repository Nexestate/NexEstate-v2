# חבילת אישור בעלים — חיזוק אבטחת תקשורת

**יעד:** `ynpdtbgmbunntckqmcaf` · `https://nexestate.co` · Vercel `nexestate_v2`  
**מיגרציה:** `supabase/migrations/20261229150000_comms_support_hardening.sql`  
**SHA-256:** `6FB2B059B720C778AE189E1D779050761DC5930EE42602E1630FD5A106971C2A`

## תאימות DB ↔ Frontend (פער זמני)

| מצב | התנהגות |
|-----|---------|
| **אחרי DB, לפני Frontend** | האפליקציה המותקנת ממשיכה: יצירת פניות, RPC תשובות, אדמין UPDATE לטיקטים. אין שימוש ב־RPC חדשים. |
| פער זמני | `INSERT` ישיר להודעות ו־`UPDATE` לקוח ל־status/admin_notes **נחסמים** — האפליקציה הנוכחית לא מסתמכת עליהם (רק RPC / אדמין). |
| **לפני DB, אחרי Frontend** | **אסור** — כפתורי סגירה/פתיחה וסטטוס פניות ציבוריות ייכשלו בלי ה־RPC. |
| סדר חובה | **1) גיבוי טרי → 2) מיגרציית DB → 3) אימות readonly → 4) merge/deploy Frontend** |

## גיבוי

- Free plan: **אין PITR**. חובה גיבוי ידני לפני SQL.
- גיבוי אחרון שנמצא מקומית: `2026-12-15T07-15-41` תחת `%USERPROFILE%\NexEstate-prod-backups\` — **ישן יותר מיום**; יש ליצור גיבוי **טרי ביום השחרור**.
- מגבלות שחזור: אין `auth.users` מלא ב־`data-public.sql`; Storage ללא קבצים; שחזור לפרודקשן = נוהל Dashboard נפרד (לא `db push`).

```powershell
cd C:\Users\User\NexEstate-v2
# בעלים בלבד — חלון PowerShell מחוץ ל-Agent
.\scripts\owner-release-assistant.ps1 -BackupOnly
node scripts/verify-backup-artifacts.mjs
```

## PowerShell — החלת המיגרציה (בעלים בלבד)

**אין להריץ מתוך Cursor Agent.**

```powershell
cd C:\Users\User\NexEstate-v2
git checkout <RELEASE_SHA>   # SHA של ה-PR אחרי merge או checkout לענף ה-RC

# 1) אימות checksum
Get-FileHash -Algorithm SHA256 .\supabase\migrations\20261229150000_comms_support_hardening.sql
# חייב: 6FB2B059B720C778AE189E1D779050761DC5930EE42602E1630FD5A106971C2A

# 2) קובץ Ack מחוץ ל-Git
$ackDir = Join-Path $env:USERPROFILE '.nexestate\approvals'
New-Item -ItemType Directory -Force -Path $ackDir | Out-Null
Set-Content -Encoding ascii -Path (Join-Path $ackDir '20261229150000.ack') `
  -Value 'checksum-sha256=6FB2B059B720C778AE189E1D779050761DC5930EE42602E1630FD5A106971C2A'

# 3) אסימון (לא מדפיסים ערך)
# קובץ: %USERPROFILE%\.nexestate\deploy\supabase.env  →  SUPABASE_ACCESS_TOKEN=...

# 4) החלה
$env:NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE = Join-Path $ackDir '20261229150000.ack'
$env:NEXESTATE_PRODUCTION_SQL_APPROVAL = 'ynpdtbgmbunntckqmcaf:20261229150000:6FB2B059B720C778AE189E1D779050761DC5930EE42602E1630FD5A106971C2A'
# הסרת דגלי Agent אם קיימים:
Remove-Item Env:CURSOR_AGENT -ErrorAction SilentlyContinue
Remove-Item Env:NEXESTATE_ALLOW_AGENT_PRODUCTION_SQL -ErrorAction SilentlyContinue

node scripts\production-apply-sql.mjs 20261229150000 supabase\migrations\20261229150000_comms_support_hardening.sql
```

## Rollback (חירום)

1. לשחזר מדיניות INSERT למשתמשים + UPDATE לבעלים מ־`20261229145000` / `20261010120000`.
2. `DROP FUNCTION IF EXISTS public.set_my_support_ticket_status(uuid, text);`
3. `DROP FUNCTION IF EXISTS public.admin_update_public_site_inquiry_status(uuid, text);`
4. `DROP TRIGGER IF EXISTS trg_support_tickets_owner_update_guard ON public.support_tickets;`
5. להחזיר גוף `append_support_ticket_message` לגרסת `20261229145000`.
6. Frontend חדש: להסיר/לכבות כפתורי RPC עד תיקון.

## אימות אחרי DB (readonly)

```powershell
npx supabase db query --remote=ynpdtbgmbunntckqmcaf --read-only -f - @"
SELECT version FROM supabase_migrations.schema_migrations WHERE version = '20261229150000';
SELECT has_table_privilege('authenticated','support_ticket_messages','INSERT') AS auth_insert;
SELECT proname FROM pg_proc WHERE proname IN ('set_my_support_ticket_status','admin_update_public_site_inquiry_status');
"@
```

צפי: `auth_insert=false`; שני ה־RPC קיימים; version ב־ledger.

## אחרי Frontend deploy

- פתיחת `/admin/support` — שינוי סטטוס פנייה ציבורית.
- לקוח: סגירה/פתיחה מחדש ב־`/broker/settings?tab=support`.
- תשובת צוות → התראה עם `?tab=support`.
- **אין** מיילים אמיתיים / פניות ייצור ללא אישור נפרד (`PRODUCTION_OWNER_TEST_PLAN_HE.md`).
