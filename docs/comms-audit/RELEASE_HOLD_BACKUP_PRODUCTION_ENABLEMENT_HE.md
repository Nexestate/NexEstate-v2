# Release Hold — הפעלת גיבוי Production (WP-BACKUP)

**סטטוס:** HOLD — **אין** ייצוא DB אמיתי · **אין** רכישת PITR/Pro · **אין** חיבור אחסון בתשלום · **אין** שמירת `BACKUP_PASSPHRASE` ב־CI/Git.  
**יעד:** `ynpdtbgmbunntckqmcaf` · `https://nexestate.co` · Vercel `nexestate_v2`  
**ענף מימוש סינתטי:** `feature/backup-functional-isolated-drill` (תרגיל מקומי בלבד)

---

## למה Hold

| סיכון | הסבר |
|--------|------|
| ייצוא logical מ־Production | מכיל PII · חובה מחוץ ל־Git · דורש אישור מפורש |
| PITR / שדרוג תוכנית | עלות קבועה (~$100+/חודש) · לא נבחר במצב Discovery |
| אחסון off-site | דורש חשבון S3/GCS/B2 + מפתחות · אין בלי אישור |
| `BACKUP_PASSPHRASE` | רק כספת בעלים — **לא** ב־`.env` ב-repo ולא ב־GitHub Secrets לתרגיל סינתטי |

הענף הנוכחי מספק **תרגיל סינתטי** (`fixtures/backup/synthetic/`) + דוחות `DRILL_REPORT.json` / `STORAGE_DRILL_REPORT.json` — **לא** מפעיל גיבוי ייצור.

---

## מה כבר קיים (Dev / סינתטי)

- תזמור: `node scripts/backup/run-wave2-drill.mjs` (עם `BACKUP_PASSPHRASE` של fixture בלבד בבדיקות).
- Postgres מבודד (אופציונלי): `BACKUP_VERIFY_DB_URL` → `restore-isolated-postgres-drill.mjs`.
- Storage: `storage-synthetic-backup.mjs` + `storage-synthetic-restore-verify.mjs`.
- בדיקות: `node scripts/backup/backup-wave2.test.mjs` · CI: `.github/workflows/backup-wave2-synthetic.yml`.
- גיבוי ידני בעלים (מחוץ לענף זה): `scripts/production-manual-backup.mjs` · `docs/OWNER_RELEASE_BACKUP_AND_SQL_HE.md`.

---

## חבילת אישור נדרשת (לפני הפעלת גיבוי אמיתי)

סמנו ✓ רק אחרי שהבעלים אישר בכתב (קובץ ack מקומי או טיקט פנימי).

### A — מדיניות ויעדים

- [ ] אישור טיוטת RPO/RTO: daily logical ≤ 24ש׳ · PITR (אם נרכש) ≤ 2דק׳ · RTO DB מבודד ≤ 4ש׳.
- [ ] בחירת מסלול: S4 בלבד / S1+S4 / S2+S4 (ראו `docs/comms-audit/BACKUP_DR_DISCOVERY_HE.md`).
- [ ] מדיניות שמירה מאושרת (יומי/שבועי/חודשי) — `lib/retention-policy.mjs` כבסיס.

### B — מפתחות וסודות

- [ ] `BACKUP_PASSPHRASE` נוצר ונשמר בכספת בעלים (לא בצ'אט).
- [ ] תוכנית רוטציה (`BACKUP_KEY_ID` / `BACKUP_PASSPHRASE_PREVIOUS`) מתועדת.
- [ ] **אין** commit של passphrase · ערך fixture לבדיקות: `nexestate-s4-synthetic-fixture-dev-only` (dev בלבד).

### C — PostgreSQL (לאחר אישור)

- [ ] הרצה ידנית אחת מ־PowerShell בעלים: `production-manual-backup.mjs` או `owner-release-assistant.ps1 -BackupOnly`.
- [ ] אימות: `verify-backup-artifacts.mjs` + `verify-backup-deep.mjs`.
- [ ] תרגיל שחזור מבודד על עותק אחרון: `verify-backup-isolated-restore.mjs <stamp>` + `BACKUP_VERIFY_DB_URL`.
- [ ] תיעוד נתיב גיבוי: `%USERPROFILE%\NexEstate-prod-backups\<stamp>\` — **מחוץ ל-Git**.

### D — Storage (נפרד מ־DB)

- [ ] רשימת buckets קריטיים מאושרת (`property-media`, `tenant-docs`, `signed-contracts`, …).
- [ ] תוכנית sync מוצפן (rclone/SDK) — **לא** ממומש ב-repo עד אישור ספק.
- [ ] תרגיל סינתטי PASS: `STORAGE_DRILL_REPORT.json` כהוכחת מבנה דוח.

### E — אוטומציה ותפעול

- [ ] אם מתוזמן ב־GitHub Actions: OIDC + bucket ייעודי · ללא הדפסת dump · dry-run התראות (`BACKUP_ALERT_DRY_RUN`) עד UAT.
- [ ] אישור `OWNER_HAS_EXISTING_OBJECT_STORAGE` רק אם קיים דלי קיים.
- [ ] Runbook כשל גיבוי + Rollback release — קישור ל־`OWNER_RELEASE_BACKUP_AND_SQL_HE.md`.

### F — גבולות Production (חובה)

- [ ] **לא** לשחזר dump מלא ל־`ynpdtbgmbunntckqmcaf` ללא חלון תחזוקה ואישור.
- [ ] **לא** לרכוש PITR / Pro / compute בשם העובד/agent.
- [ ] **לא** לייצא נתונים לספק חיצוני דרך Agent/Cursor.

---

## Rollback / ביטול

1. עצירת cron/workflow גיבוי (אם הופעל).
2. מחיקת Secrets זמניים ב־CI (לא מחיקת כספת בעלים).
3. המשך גיבוי ידני בלבד עד החלטה חדשה.
4. אין שינוי schema או Edge כחלק מחבילת גיבוי.

---

## קריטריון מיזוג ענף סינתטי זה

מותר למזוג ל־`main` **רק** סקריפטים/תיעוד/בדיקות סינתטיות (סיכון נמוך).  
**הפעלת** גיבוי Production נשארת תחת Hold עד שכל סעיפי A–F מאושרים בנפרד.

**פקודת אימות מקומית (סינתטי):**

```powershell
cd C:\Users\User\NexEstate-v2-hotfix-inquiry-email
$env:BACKUP_PASSPHRASE = 'nexestate-s4-synthetic-fixture-dev-only'
$env:BACKUP_ALERT_DRY_RUN = 'true'
node scripts/backup/backup-wave2.test.mjs
```

אופציונלי Postgres מקומי:

```powershell
$env:BACKUP_VERIFY_DB_URL = 'postgresql://postgres:postgres@127.0.0.1:54422/postgres'
node scripts/backup/run-wave2-drill.mjs
```

---

## קישורים

- Discovery: `docs/comms-audit/BACKUP_DR_DISCOVERY_HE.md`
- תכנית Wave 2: `docs/comms-audit/BACKUP_WAVE2_PLAN_HE.md`
- שחרור SQL + גיבוי ידני: `docs/OWNER_RELEASE_BACKUP_AND_SQL_HE.md`
- כלי S4: `scripts/backup/README_S4_HE.md` · `scripts/backup/README_WAVE2_HE.md`