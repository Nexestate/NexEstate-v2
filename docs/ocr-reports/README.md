# דוחות OCR מקומיים

אין לשמור ב-Git:

- טקסט גולמי מלא (`*.txt`)
- דוחות עם שמות, ת.ז., ח.פ. או סכומים אמיתיים של לקוח

## הרצה מקומית (אמרטק / מסחרי)

```powershell
$env:LOCAL_COMMERCIAL_PDF = 'C:\path\to\lease.pdf'
$env:LEASE_EXTRACT_REPORT_OUT = "$env:TEMP\nexestate-lease-extract-report.json"
npx playwright test e2e/local-commercial-lease-ocr.spec.ts --project=desktop
```

או:

```powershell
npx vite-node scripts/local-lease-extract-once.mts "C:\path\to\lease.pdf"
```

ניתן לצרף לדוח מסירה רק **מדדים מצומצמים** (אורך טקסט, סטטוס שדות, אין PII).