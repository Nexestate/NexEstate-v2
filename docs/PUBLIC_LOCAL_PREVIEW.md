# תצוגת בעלים מקומית (ללא Vercel Preview)

```powershell
cd C:\Users\User\NexEstate-v2
# ודאו Supabase מקומי פועל (54421)
npm run dev
```

פתחו:

| רוחב | כלי |
|------|-----|
| 390×844 | DevTools → מכשיר נייד |
| 768×1024 | טאבלט |
| 1280×860 | שולחן עבודה |

**דפים:**

- http://localhost:5173/solutions  
- http://localhost:5173/solutions/brokers  
- http://localhost:5173/prices  
- http://localhost:5173/calculator  

**מטא-תגים:** ב-SPA מוגדרים ב-`setPublicPageMeta`; לבדיקת HTML ראשוני לזחלנים השתמשו ב-`curl -s http://localhost:5173/solutions/brokers` לאחר build (`npm run build && npm run preview`) אם נדרש אימות prerender מקומי קיים.