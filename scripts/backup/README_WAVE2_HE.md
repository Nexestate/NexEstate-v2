# WP-BACKUP Wave 2 — הרחבת S4 (Dev / סינתטי)

תכנית מלאה: `docs/comms-audit/BACKUP_WAVE2_PLAN_HE.md`

## סקריפטים חדשים
| סקריפט | תפקיד |
|--------|--------|
| `run-wave2-drill.mjs` | תזמור: אימות artifact · שחזור קובץ · גיבוי storage סינתטי · drill Postgres |
| `restore-isolated-postgres-drill.mjs` | שחזור ל־DB מקומי + בדיקות נתונים/RLS + `DRILL_REPORT.json` |
| `storage-synthetic-backup.mjs` | bundle מוצפן ל־`fixtures/backup/synthetic/storage/` |
| `storage-synthetic-restore-verify.mjs` | פענוח bundle + `STORAGE_DRILL_REPORT.json` (RPO/RTO) |
| `lib/drill-rpo-rto.mjs` | מבנה דוח RPO/RTO + יעדי טיוטה לייצור |
| `backup-wave2.test.mjs` | בדיקות Wave 2 + S4 |

## ספריות
`lib/retention-policy.mjs` · `lib/key-management.mjs` · `lib/storage-providers.mjs` · `lib/backup-failure-alert.mjs`

## משתנים
| משתנה | שימוש |
|--------|--------|
| `BACKUP_PASSPHRASE` | הצפנה (חובה) |
| `BACKUP_VERIFY_DB_URL` | Postgres מקומי לתרגיל (אופציונלי) |
| `BACKUP_ALERT_DRY_RUN` | ברירת מחדל `true` — אין כתיבה ל־DB |
| `OWNER_HAS_EXISTING_OBJECT_STORAGE` | `true` — המלצת ספק ב־drill summary |

## CI
`.github/workflows/backup-wave2-synthetic.yml` — workflow_dispatch + cron יומי; מריץ `backup-wave2.test.mjs` בלבד.