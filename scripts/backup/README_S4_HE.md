# WP-BACKUP S4 — ערכת כלים (Dev בלבד)

**פרויקט (תיעוד):** `ynpdtbgmbunntckqmcaf` · **לא** מייצא נתוני Production · **לא** מחבר אחסון בתשלום · **לא** מפעיל PITR.

## מטרה
טיוטת מימוש לגיבוי logical מוצפן (אפשרות S4 ב־`docs/comms-audit/BACKUP_DR_DISCOVERY_HE.md`): הצפנת קבצי dump, אימות checksum, ותרגיל שחזור על **fixtures סינתטיים** בלבד.

## משתנה סביבה
| משתנה | שימוש |
|--------|--------|
| `BACKUP_PASSPHRASE` | מפתח סיסמה ל־AES-256-GCM (scrypt + GCM). **אסור** להדפיס, לשמור ב־Git, או לשלוח ללוגים. |

לפיתוח מקומי על ה־fixture המצורף בלבד (לא סוד Production):
`nexestate-s4-synthetic-fixture-dev-only` — מופיע רק כדי שתרגול שחזור יעבוד על `fixtures/backup/synthetic/`; גיבוי אמיתי דורש passphrase בעלים ב־vault נפרד.

## סקריפטים
```bash
# הצפנה / פענוח
BACKUP_PASSPHRASE='…' node scripts/backup/encrypt-file.mjs encrypt <קלט> <פלט.enc>
BACKUP_PASSPHRASE='…' node scripts/backup/encrypt-file.mjs decrypt <קלט.enc> <פלט>

# אימות גודל + SHA-256 + פענוח יבש (dry-run)
BACKUP_PASSPHRASE='…' node scripts/backup/verify-backup-artifact.mjs fixtures/backup/synthetic/sample.sql.enc fixtures/backup/synthetic/MANIFEST.json

# תרגיל שחזור — רק תחת fixtures/backup/synthetic/
BACKUP_PASSPHRASE='…' node scripts/backup/restore-synthetic-drill.mjs

# בדיקות
BACKUP_PASSPHRASE='nexestate-s4-synthetic-fixture-dev-only' node scripts/backup/backup-s4.test.mjs
```

## מדיניות שמירה (טיוטה — דורש אישור בעלים לפני Production)
| שכבה | שמירה מוצעת | הערות |
|------|--------------|--------|
| יומי | 7 עותקים | dumps logical מוצפנים |
| שבועי | 4 עותקים | snap אחד לשבוע |
| חודשי | 6 עותקים | compliance / audit |

ניקוי אוטומטי ובucket off-site לייצור **לא** מחוברים — Wave 2 מוסיף תזמון **סינתטי** בלבד (`.github/workflows/backup-wave2-synthetic.yml`).  
פרטים: `README_WAVE2_HE.md` · `docs/comms-audit/BACKUP_WAVE2_PLAN_HE.md`.

## גבולות
- אין `supabase db dump` מרחוק, אין חיבור S3/GCS/B2, אין שינוי Secrets בפרויקט.
- dumps אמיתיים של Postgres או Storage דורשים **אישור בעלים מפורש** ו־runbook נפרד.
- קובץ `production-manual-backup.mjs` הקיים הוא נתיב legacy נפרד; S4 לא מחליפו אוטומטית.

## פורמט קובץ מוצפן
`NXBK1` + salt (16) + IV (12) + authTag (16) + ciphertext — AES-256-GCM, מפתח מ־scrypt של `BACKUP_PASSPHRASE`.