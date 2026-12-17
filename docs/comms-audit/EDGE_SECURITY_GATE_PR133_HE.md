# PR #133 — שערי אבטחת Edge (מעודכן אחרי forward-fix)

**פסק דין מקומי אחרי fix: PASS_LOCAL** — לפרוס Edge רק אחרי apply בעלים של `20261229161000`.

| בדיקה | תוצאה |
|--------|--------|
| `20261229160000` בפרוד (ללא שינוי) | ✓ נשמר |
| RPC → `service_role` בלבד | ✓ |
| Retry לא כובש `sending` טרי | ✓ |
| Stale >5ד׳ ניתן לשחזור | ✓ |
| Finalize דורש `claim_token` תואם | ✓ old worker נדחה |
| Idempotency-Key יציב ב־stale reclaim | ✓ |
| מפתח חדש אחרי failed | ✓ |
| Visitor/Admin עצמאיים | ✓ |
| רשומות קיימות ללא שינוי נתונים | ✓ |
| בדיקה מקומית | `node scripts/local-inquiry-email-claim-concurrency.test.mjs` → PASS |

## ארטיפקטים

| קובץ | SHA-256 |
|------|---------|
| `20261229161000_…sql` | `a0959ff822a5f6417c64104012b3decbcd879496d315e20b35a2e49ad0be5e14` |
| `notify-public-inquiry/index.ts` | `66d0e55cbf781e8363b0081a91298b49b32c92e83a525a990c9a2ea341ca6f40` |
| `_shared/resend.ts` | `b18e45adae8e1fa7188fb779392728cd41dd7f25790dbfa90ccd0c0ef1232c83` |

הוראות בעלים: `OWNER_PS51_PR133_CONCURRENCY_FIX_HE.md`
