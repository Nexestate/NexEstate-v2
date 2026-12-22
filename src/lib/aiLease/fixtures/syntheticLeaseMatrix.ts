/** Synthetic lease texts for local evaluation. No real parties or production documents. */

export const SYNTHETIC_RESIDENTIAL_HEBREW = `
הסכם שכירות למגורים
המשכיר: יוסי דוגמה ת.ז. 000000000
השוכר: דנה דוגמה ת.ז. 111111118
כתובת הנכס: רחוב הדקל 4 חיפה, דירה 7
תחילת השכירות: 01.03.2026
סיום השכירות: 28.02.2027
דמי שכירות חודשיים: 4,200 ₪ כולל מע"מ
`.trim();

export const SYNTHETIC_VAT_NOT_CHARGED = `
הסכם שכירות
השוכר: עמותת דוגמה
דמי שכירות: 3,000 ₪
מע"מ לא חל על עסקה זו
תחילה: 15.01.2026
סיום: 14.01.2027
`.trim();

export const SYNTHETIC_ANNEX_RENT_CHANGE = `
נספח לחוזה שכירות
תאריך תחולה: 01.06.2026
דמי השכירות יעודכנו ל-5,100 ₪ לחודש
יתר תנאי החוזה נותרים בתוקף
`.trim();

export const SYNTHETIC_ENGLISH_COMMERCIAL = `
Commercial lease agreement
Landlord: Sample Holdings Ltd company no. 512345678
Tenant: Example Tenant Ltd company no. 516136066
Premises: 10 Herzl Street Tel Aviv unit 12
Start date: 01.07.2021
End date: 30.06.2026
Monthly rent: 4180 ILS plus VAT
`.trim();

export const SYNTHETIC_MISSING_RENT = `
הסכם שכירות
השוכר: חברת בדיקה בע"מ ח.פ. 516136066
הנכס: רחוב הבדיקה 1
תחילה: 01.01.2026
סיום: 31.12.2026
`.trim();
