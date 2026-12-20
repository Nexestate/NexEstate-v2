# NexEstate — סביבת פיתוח מקומית (worktree)

## נקודת אמת

- **GitHub `main`:** `b1eb1e8` (PR #189) ומעלה.
- **ספריית עבודה מומלצת לגל נוכחי:** `C:\Users\User\nx-product-completion` על ענף `feature/wave-4-broad-development`.

## למה אין `git checkout main` כאן?

ענף `main` כבר **משויך ל-worktree אחר**:

`C:\Users\User\nx-wt-finance-automations-wave` → `[main]` (עשוי להיות מאחורי `origin/main`).

זה תקין ב-Git. **אין למחוק** worktrees אחרים בלי תיאום.

## מה לעשות

1. פיתוח ו-PR: **`nx-product-completion`** בלבד, מ-`origin/main`.
2. עדכון מקומי: `git fetch origin` ואז `git reset --hard origin/main` **רק** בענף feature (לא על `main` ב-worktree השני).
3. מיזוג לפרוד: תמיד דרך **PR** ל-`main` ב-GitHub — לא `git push` ישיר מספריית זו ל-`main`.
4. אם צריך `main` נקי מקומית: `git worktree add C:\Users\User\nx-main-sync main` (נתיב חדש), או עדכן את `nx-wt-finance-automations-wave` ידנית.

## אימות

```powershell
git worktree list
git fetch origin
git log -1 origin/main --oneline
```