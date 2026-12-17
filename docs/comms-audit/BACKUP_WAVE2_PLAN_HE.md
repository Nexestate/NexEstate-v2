# WP-BACKUP Wave 2 — תכנית גיבוי מלאה (PostgreSQL + Storage) · Dev בלבד

**סטטוס:** DEVELOPMENT · **לא** COMPLETED · **אין** ייצוא Production · **אין** חיבור אחסון בתשלום בלי אישור  
**פרויקט:** `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`  
**ענף:** `feature/backup-s4-dev-toolkit` (PR #148)  
**כלי סינתטי:** `scripts/backup/run-wave2-drill.mjs` · `scripts/backup/backup-wave2.test.mjs`

---

## 1. PostgreSQL — גיבוי logical מלא (תכנון)

| שלב | תוכן | Wave 2 |
|-----|------|--------|
| יצירה | `supabase db dump` / `pg_dump` (roles+schema+data) **רק לאחר אישור בעלים** | מתועד, לא מופעל מה-repo |
| הצפנה | מעטפת `NXBK1` (AES-256-GCM + scrypt) · `BACKUP_PASSPHRASE` | `scripts/backup/lib/crypto-backup.mjs` |
| אימות | SHA-256 על ciphertext + plaintext · גודל מינימלי | `verify-backup-artifact.mjs` |
| שחזור מבודד | DB מקומי זמני · ספירות + RLS | `restore-isolated-postgres-drill.mjs` + fixtures |

**RPO/RTO (סינתטי בלבד):**  
- RPO נמדד בדrill כהפרש בין `backup_simulated_at` ב־`MANIFEST.json` לזמן שחזור.  
- RTO נמדד כ־`measured_rto_ms` ב־`fixtures/backup/synthetic/drill-out/DRILL_REPORT.json`.

יעדי ייצור (לאישור): RPO ≤ 24ש׳ (daily S4) · RTO ≤ 4ש׳ DB מבודד.

---

## 2. Storage — גיבוי נפרד (חובה)

אובייקטי Supabase Storage **לא** נכללים ב־DB dump.

| Bucket (ייצור) | תוכן קריטי | גיבוי מוצע |
|----------------|------------|------------|
| `property-media` | תמונות נכסים | sync יומי מוצפן + manifest |
| `tenant-docs` | מסמכי שוכרים | sync יומי מוצפן |
| `signed-contracts` | PDF חתומים | sync יומי + שמירה ארוכה |

**Wave 2 (dev):** `fixtures/backup/synthetic/storage/objects.json` מדמה רשימת אובייקטים ·  
`storage-synthetic-backup.mjs` יוצר `objects.json.enc` + `STORAGE_MANIFEST.json` ·  
`storage-synthetic-restore-verify.mjs` → `drill-out/STORAGE_DRILL_REPORT.json` — **ללא** קריאות API.

ייצור (עתידי, אחרי אישור): `rclone` / SDK עם מפתח read-only · כל אובייקט מוצפן לפני העלאה או SSE-KMS בדלי נפרד.

---

## 3. הצפנה וניהול מפתחות

| נכס | מיקום | הערה |
|-----|--------|------|
| `BACKUP_PASSPHRASE` | כספת בעלים | אסור ב־Git/CI logs |
| `BACKUP_KEY_ID` | תווית סבב | `lib/key-management.mjs` |
| `BACKUP_PASSPHRASE_PREVIOUS` | כספת בעלים | רוטציה; עד פקיעת שכבות monthly |

סבב רוטציה: `keyRotationRunbookSteps()` באותו מודול — ידני בגל Wave 2.

---

## 4. מדיניות שמירה (retention)

טיוטה מוסכמת (אישור בעלים לפני Production):

| שכבה | מספר עותקים | שימוש |
|------|-------------|--------|
| יומי | 7 | dumps + storage manifests |
| שבועי | 4 | snapshot שבועי |
| חודשי | 6 | audit / compliance |

קוד עזר: `scripts/backup/lib/retention-policy.mjs` (`RETENTION_DEFAULTS`, `planRetentionPrune`).

---

## 5. מניעת מחיקה מקרית (accidental deletion)

1. **Object versioning** על דלי הגיבוי.  
2. **Object Lock / retention** (Compliance) לשכבות חודשיות — ללא מחיקה גם על ידי root רגיל.  
3. **IAM נפרד:** משתמש גיבוי = `PutObject` בלבד; משתמש ניקוי = role נפרד + MFA + אישור כפול.  
4. **הפרדת חשבון:** דלי backup באזור/חשבון שונה מ־Production app keys.  
5. **אין** `DeleteObject` ב־CI גיבוי — ניקוי רק job ייעודי עם allowlist prefix.

---

## 6. תזמון אוטומטי (design)

| מנגנון | תדירות מוצעת | Wave 2 |
|--------|--------------|--------|
| GitHub Actions `backup-wave2-synthetic.yml` | יומי 03:00 UTC (סינתטי) | קיים — בדיקות בלבד |
| ייצור עתידי | dump + encrypt + upload | דורש Secrets + אישור בעלים |

OIDC לענן (S3/B2) — מתועד ב־discovery; לא מוגדר ב-repo.

---

## 7. Checksum verification

- קובץ מוצפן: SHA-256 ב־manifest (`encrypted_sha256`).  
- תוכן לאחר פענוח: `plaintext_sha256`.  
- שחזור: השוואת hash + שאילתות post-restore ב־`restore-isolated-postgres-drill.mjs`.

---

## 8. התראות כשל גיבוי (WP-D hook)

ללא שליחה אמיתית ב־Wave 2:

- `lib/backup-failure-alert.mjs` · `BACKUP_ALERT_DRY_RUN=true` (ברירת מחדל).  
- Payload מיועד ל־`notifications` / `notification_events` (Sprint D): `type=backup_job_failed`, `dedupe_key`, `severity_kind=incident`.  
- ייצור: Edge `check-alerts` או `emit_notification` RPC — **לא ממומש** בגל זה.

---

## 9. השוואת ספקי אחסון + המלצה

מטריצה: `scripts/backup/lib/storage-providers.mjs`  
`recommendProvider(ownerHasExistingObjectStorage)`:

1. **אם לבעלים כבר יש S3-compatible (MinIO/Wasabi/AWS):** העדפת שימוש באותו דלי/חשבון — עלות שולית נמוכה + versioning קיים.  
2. **אחרת:** Backblaze B2 דלי ייעודי מוצפן + S4 logical dumps.  
3. **Supabase S1/S2:** שכבה משלימה ל־DB בלבד — לא מחליפה Storage sync.

**סטאק מומלץ (לאישור):** Owner-existing או B2 + S4 מוצפן + תרגול רבעוני מבודד.

---

## 10. הפעלה מקומית (סינתטי)

```bash
set BACKUP_PASSPHRASE=nexestate-s4-synthetic-fixture-dev-only
node scripts/backup/backup-wave2.test.mjs
# או
node scripts/backup/run-wave2-drill.mjs
```

תיעוד S4: `scripts/backup/README_S4_HE.md` · Wave 2 מורחב: `scripts/backup/README_WAVE2_HE.md`

---

## קריטריוני קבלה ל-Wave 2 (DEVELOPMENT)

- [x] תכנית PostgreSQL + Storage נפרד  
- [x] הצפנה + key management מתועדים  
- [x] retention + מניעת מחיקה (design)  
- [x] תזמון synthetic CI + checksum  
- [x] alert hook (dry-run)  
- [x] drill מבודד + post-restore + RPO/RTO סינתטי  
- [ ] חיבור אחסון / dump אמיתי — **חסום עד אישור בעלים**  
- [ ] COMPLETED — **לא** — נשאר DEVELOPMENT