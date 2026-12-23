/** Held-out synthetic texts. Not used to develop extraction rules. No real parties. */

export const HELD_OUT_MULTIPAGE_HEBREW = `
--- עמוד 1 ---
הסכם שכירות למגורים
המשכיר: אבי דוגמה ת.ז. 000000018
השוכר: נועה דוגמה ת.ז. 111111118
--- עמוד 2 ---
כתובת הנכס: רחוב האלון 8 ירושלים, דירה 3
שטח: 72 מ"ר
--- עמוד 3 ---
תחילת השכירות: 01.04.2026
סיום השכירות: 31.03.2027
דמי שכירות חודשיים: 5,600 ₪ כולל מע"מ
ערבות בנקאית: 11,200 ₪
`.trim();

export const HELD_OUT_MULTIPAGE_ENGLISH = `
--- עמוד 1 ---
Commercial lease agreement
Landlord: North Sample Ltd company no. 512345678
Tenant: South Example Ltd company no. 516136066
--- עמוד 2 ---
Premises: 22 Sample Street Haifa unit 4
Area: 110 sqm
--- עמוד 3 ---
Start date: 01.02.2026
End date: 31.01.2028
Monthly rent: 7300 ILS plus VAT
`.trim();

export const HELD_OUT_PARTY_ROLES = `
הסכם שכירות מסחרי
המשכיר: נכסי דוגמה בע"מ ח.פ. 512345678
איש קשר משכיר: מיכל דוגמה
השוכר: מסחר דוגמה בע"מ ח.פ. 516136066
איש קשר: רונית דוגמה
מורשה חתימה: אלון דוגמה
כתובת הנכס: רחוב הנמל 2 אשדוד, יחידה 9
תחילת השכירות: 15.05.2026
סיום השכירות: 14.05.2029
דמי שכירות: 9,800 ₪ בתוספת מע"מ
`.trim();

export const HELD_OUT_DENSE_OPTIONS = `
הסכם שכירות
השוכר: דנה דוגמה ת.ז. 111111118
המשכיר: יוסי דוגמה
יחידה 5 שטח 64 מ"ר
תחילה 01.06.2026 סיום 31.05.2027
דמי שכירות חודשיים 4,900 ₪
הצמדה למדד המחירים לצרכן
אופציה להארכה 12 חודשים
ביטוח צד שלישי
ערבות בנקאית 9,800 ₪
`.trim();
