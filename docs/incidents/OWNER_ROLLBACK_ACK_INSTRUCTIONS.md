# הוראות בעלים — אישור והרצת rollback (לא על ידי Agent)

**פרויקט:** `ynpdtbgmbunntckqmcaf`  
**קובץ:** `supabase/migrations-held/20261229110000_wave_b_plus_production_rollback.sql`  
**SHA-256:** `2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638`

## שלב 1 — בדיקות לפני הרצה (בוצעו ב-read-only)

וודאו שהמצב בפרודקשן עדיין תואם: ledger `20261229100000` קיים; `invite_agency_member` מכיל `agency_invite`; אין `20261229110000`.

## שלב 2 — קובץ Ack (הבעלים יוצר ידנית)

במחשב **שחרור** (לא בסביבת Cursor Agent), צרו תיקייה:

`%USERPROFILE%\.nexestate\approvals\`

צרו קובץ טקסט **בלי שורות נוספות**:

`%USERPROFILE%\.nexestate\approvals\20261229110000.ack`

תוכן הקובץ (שורה אחת בדיוק):

```
checksum-sha256=2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638
```

**אל** תאפשרו ל-Agent ליצור קובץ זה.

## שלב 3 — סשן PowerShell לבעלים בלבד

```powershell
cd C:\Users\User\NexEstate-v2

# PAT רק בסשן זה — מקובץ deploy מחוץ לריפו (ראו OWNER_PRODUCTION_CREDENTIAL_ISOLATION.md)
$env:SUPABASE_ACCESS_TOKEN = (Get-Content "$env:USERPROFILE\.nexestate\deploy\supabase.env" -Raw).Trim()

$env:NEXESTATE_PRODUCTION_SQL_OWNER_ACK_FILE = "$env:USERPROFILE\.nexestate\approvals\20261229110000.ack"
$env:NEXESTATE_PRODUCTION_SQL_APPROVAL = "ynpdtbgmbunntckqmcaf:20261229110000:2438ad80819ded4237a2cca1b505d0a994044d44279cd47a7814e740195a0638"

node scripts/production-apply-sql.mjs 20261229110000 supabase/migrations-held/20261229110000_wave_b_plus_production_rollback.sql
```

## שלב 4 — אימות read-only

עיינו ב-`docs/incidents/ROLLBACK_PRODUCTION_VERIFICATION.md`.

## כשל / שחזור

- אם `db query` נכשל באמצע — אל תריצו repair ידני בלי לבדוק בדשבורד מה השתנה.
- שמרו פלט הטרמינל; פנו לסוכן לניתוח read-only לפני ניסיון שני.