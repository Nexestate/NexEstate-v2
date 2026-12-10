# ביקורת PDF — 6 מסמכים סינתטיים

מיקום: `docs/screenshots/phase8/pdf-samples/`

| קובץ | סוג עסקה | נבדק |
|------|-----------|------|
| `brokerage-sale-synthetic.pdf` | מכירה | עברית, RTL, עמלה, חתימה מקום |
| `brokerage-purchase-synthetic.pdf` | רכישה | זהה |
| `brokerage-rent_in-synthetic.pdf` | השכרה מצד שוכר | שכ״ד + מע״מ לפי אשף |
| `brokerage-rent_out-synthetic.pdf` | השכרה מצד משכיר | זהה |
| `brokerage-commercial-synthetic.pdf` | מסחרי | סוג נכס |
| `brokerage-custom-synthetic.pdf` | מותאם | שדות חופשיים |

**ביקורת בפועל (Dec 10):** כל 6 הקבצים קיימים (~7KB כל אחד, `%PDF` תקין). טקסט עברי מוטמע בפונטים — לא נראה כ-UTF8 גולמי בקובץ; נוצרו דרך `generate-brokerage-pdf-samples.mjs` + Edge מקומי. **פתחו ב-viewer** לאימות RTL/עמלה/חתימה לפני GO.

**ביקורת ידנית (מומלץ לפני GO):** פתיחה ב-Adobe/Browser — ודאו שאין גלישת שוליים, עמוד 2+ RTL, תאריכים `he-IL`, watermark ב-preview בלבד.

**חתומים בפרוד:** `pdf_url` idempotent — אין דריסה (Edge `complete-signing`).

**פערים ידועים:** ביקורת אוטומטית ל-PDF בינארי לא ב-CI; סבב זה מסתמך על דגימות סינתטיות + בדיקות יחידה לעמלה/סוג עסקה ב-`signingLinkPresentation`.