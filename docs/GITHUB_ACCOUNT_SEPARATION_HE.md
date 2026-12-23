# הפרדת חשבונות GitHub — NexEstate בלבד

בדיקה במצב קריאה בלבד. לא נותקו חשבונות, לא בוטלו טוקנים, לא הוסרו Collaborators, ולא שונו הגדרות גלובליות.

## ממצאים

| פריט | מצב |
|---|---|
| מאגר | `Nexestate/NexEstate-v2` |
| בעלים | `Nexestate` עם הרשאת admin |
| Collaborator | `Adwrks365` עם הרשאת write, לא admin, לא חבר בארגון `Nexestate` |
| זהות Git גלובלית | `Adwrks365` / `info@adwrks.co.il` מתוך `C:/Users/User/.gitconfig` |
| זהות Git מקומית במאגר | אין דריסה מקומית |
| GitHub CLI פעיל | `Adwrks365`. החשבון `Nexestate` מחובר אך לא פעיל |
| Push | `credential.https://github.com.helper` מפעיל את `gh auth git-credential`, ולכן משתמש בחשבון הפעיל `Adwrks365` |
| Git Credential Manager | `git credential-manager github list` מציג `Nexestate` |
| פתיחת PR ומיזוג | `#213`–`#219` נפתחו ומוזגו על ידי `Adwrks365`. `#221` נפתח על ידי `Adwrks365`. בבדיקה ב-23.12.2026 החשבון הפעיל עדיין `Adwrks365`; `Nexestate` מחובר ב-keyring אך לא פעיל |
| Vercel | פריסות נוצרות על ידי `vercel[bot]`. אין תלות שנמדדה בטוקן Git של `Adwrks365` לפריסה עצמה. חיבור GitHub של פרויקט Vercel לא נבדק בלי CLI של Vercel |
| MCP | `supabase-nexestate` מחובר לפרויקט `ynpdtbgmbunntckqmcaf` |

מכאן ההתראות למייל ADWRKS: הפעולות רצות כ-`Adwrks365`.

## פתרון קבוע ברמת הפרויקט בלבד

אין לשנות `~/.gitconfig` ואין להחליף את החשבון הפעיל הגלובלי של `gh`, כדי לא לפגוע בפרויקטים אחרים.

1. ליצור תיקיית הזדהות מקומית למאגר בלבד, למשל `C:\Users\User\NexEstate-v2-clean\.gh-nexestate` (לא נכנסת ל-Git).
2. בחלון PowerShell של הפרויקט בלבד:
   ```powershell
   $env:GH_CONFIG_DIR = 'C:\Users\User\NexEstate-v2-clean\.gh-nexestate'
   gh auth login
   ```
   להתחבר כ-`Nexestate`.
3. באותו מאגר בלבד, בלי `--global`:
   ```powershell
   git config --local user.name "Nexestate"
   git config --local user.email "<המייל של חשבון Nexestate>"
   git config --local credential.https://github.com.helper ""
   git config --local credential.https://github.com.helper "!gh auth git-credential"
   ```
   `gh` בחלון הזה יקרא את `GH_CONFIG_DIR` המקומי.
4. לא להעתיק טוקנים לקבצים בתוך המאגר.

## איך מוודאים שהגישה החדשה עובדת

בחלון שבו `GH_CONFIG_DIR` מצביע לתיקיית הפרויקט:

1. `gh api user --jq .login` מחזיר `Nexestate`.
2. `git ls-remote origin HEAD` מצליח.
3. פתיחת PR ניסיון מענף תיעוד, והמחבר הוא `Nexestate`.
4. מיזוג PR בטוח אחד, והממזג הוא `Nexestate`.
5. פריסת Vercel עדיין נוצרת אחרי המיזוג.

## מתי בטוח להסיר את Adwrks365

רק אחרי שכל אלה עברו בחשבון `Nexestate`: push, פתיחת PR, מיזוג, ופריסת Production. גם אז ההסרה דורשת אישור מפורש. עד אז `Adwrks365` נשאר Collaborator כדי לא לנעול את הגישה.
