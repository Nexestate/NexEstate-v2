# AI Lease Contract Import, Reconciliation & Versioning — Discovery (P1)

**סטטוס:** Inventory + תכנון + פיילוט סינתטי · **אין חוזים אמיתיים ב־GitHub · אין ספק AI ללא אישור**

## Inventory קיים (למחזר)
- `leases` · `LeasesPage` · `leasesService` · חידוש + VAT (`LeaseVatFields`, `rentVat`)
- PDF/הסכמים: `generate-agreement-pdf` · `signing_links` · `SignPage`
- Storage flags: tenant-documents / media uploads
- Finance ledger (flag) — לשמירת היסטוריית מחיר/מע״מ
- **אין** OCR/LLM פעיל במוצר

## מטרת המודול
העלאת תיק חוזים → חילוץ → התאמה לנכס/יחידה/שוכר → אישור אנושי → גרסאות/נספחים → Audit.

## פיילוט שלב 0 (סינתטי בלבד)
1. 3 קבצי PDF/DOCX סינתטיים תחת `fixtures/ai-lease/synthetic/` (ללא PII אמיתי).  
2. Pipeline מקומי: parse stub → JSON extraction schema → diff UI mock.  
3. אין קריאה לספק ענן בשלב 0 (או mock adapter).

## כללי בטיחות (חובה בקוד)
- לא להמציא שדות חסרים.  
- לא לדרוס ערכים קיימים אוטומטית.  
- לא ליצור שוכרים כפולים.  
- לא לשנות הכנסות היסטוריות / שיעורי מע״מ היסטוריים.  
- תקופות מחיר נפרדות.  
- מקור+עמוד+confidence לכל שדה.  
- Storage פרטי · Audit · שחזור מבוקר.

## קריטריוני קבלה לשלב תכנון
- [x] JSON schema לחילוץ (`docs/ai-lease/extraction-schema.json`)  
- [x] reconciliation (לוגיקה TS — `reconcileDiff` בפיילוט)  
- [ ] רשימת הרשאות RLS  
- [x] 3 fixtures סינתטיים (`fixtures/ai-lease/synthetic/`)  
- [ ] החלטת ספק AI (ממתינה לאישור)  

## קשר ל־29 חוזים ב־Production
קליטה עתידית רק אחרי אישור פרטני לנתונים — לא חלק מפיילוט הסינתטי.
