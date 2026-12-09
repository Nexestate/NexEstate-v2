# Vercel CLI — NexEstate (`nexestate_v2`) בלבד

**מטרה:** קישור מקומי של `NexEstate-v2` לפרויקט Vercel **בלי** שינוי env בפרוד, **בלי** deploy לאימות.

## אימות Production (ידני — מאושר 8 Dec 2026)

| שדה | ערך |
|-----|-----|
| Project | `nexestate_v2` |
| Team (Dashboard) | `nexus-d804` |
| Branch | `main` |
| Production SHA | `1e2ccf1` |
| Status | Ready |
| URL | https://www.nexestate.co |

Preview `security/pr7-profile-role-guard-ready` @ `3b00fb7` — Ready.

---

## מצב CLI בסשן (8 Dec 2026)

| בדיקה | תוצאה |
|--------|--------|
| `vercel whoami` | `info-88828003` |
| Teams זמינים לטוקן הנוכחי | **`adwrks` בלבד** |
| `--scope nexus-d804` | **`The specified scope does not exist`** |
| `nexestate_v2` ב-`vercel project ls` | **לא מופיע** (פרויקט תחת team אחר) |

**חסימה (ACC-002):** הטוקן המקומי של Vercel CLI לא חבר ב-team **Nexus** (`nexus-d804`). לא ניתן לבצע `vercel link` או `vercel list --environment production` עד שיחשף ה-team לחשבון שממנו מחוברים.

**זה לא חוסם פיתוח מקומי או בדיקות Supabase Local.**

---

## פתרון מומלץ (ללא שינוי פרויקטים אחרים ב-Vercel)

### אופציה A — חברות ל-team Nexus (מומלץ)

1. התחבר ל-[Vercel Dashboard](https://vercel.com) כבעלים / מנהל **Nexus** (`nexus-d804`).
2. **Team Settings → Members** → הזמן את אותו משתמש שבו משתמשים ב-CLI (`info-88828003` / חשבון Adwrks) **ל-team Nexus בלבד** (Role: Member מספיק לקריאת deployments).
3. במכונה מקומית (טרמינל אינטראקטיבי):
   ```bash
   cd NexEstate-v2
   npx vercel login
   npx vercel teams ls
   ```
   ודא ש-`nexus-d804` מופיע.
4. קישור **רק לתיקייה הזו** (יוצר `.vercel/project.json` — לא משנה פרויקטים אחרים):
   ```bash
   npx vercel link --yes --scope nexus-d804 --project nexestate_v2
   ```
5. אימות ללא deploy:
   ```bash
   npx vercel list --scope nexus-d804 --environment production
   ```
   השווה SHA ל-`1e2ccf1`.

`.vercel/` — להוסיף ל-`.gitignore` אם עדיין לא (קישור מקומי).

### אופציה B — טוקן ייעודי ל-NexEstate (בלי להחליף default login)

1. Dashboard → Team **Nexus** → **Settings → Tokens** → Create token (read-only מספיק לאימות).
2. שמור ב-password manager כ-`NEXESTATE_VERCEL_TOKEN` — **לא ב-git**.
3. חד-פעמי:
   ```bash
   set NEXESTATE_VERCEL_TOKEN=<token>
   npx vercel link --yes --scope nexus-d804 --project nexestate_v2 --token %NEXESTATE_VERCEL_TOKEN%
   npx vercel list --scope nexus-d804 --environment production --token %NEXESTATE_VERCEL_TOKEN%
   ```

Project ID אפשר להעתיק מ-**Project Settings → General** ב-Dashboard אם `link` דורש ID.

---

## מה לא לעשות

- אין `vercel deploy` רק לאימות SHA (כבר אומת ב-Dashboard).
- אין שינוי משתני סביבה Production / Preview ב-Vercel בסשן CLI זה.
- אין קישור Insytix או פרויקטים תחת `adwrks` לרפו NexEstate.

---

## קישור ל-Audit

ראה `docs/NEXESTATE_AUDIT_FINDINGS.json` → **ACC-002** (Vercel CLI on Adwrks team only).