# תצוגת שכ״ד ומע״מ

## אחסון ב-DB

- `leases.monthly_rent` — סכום חוזה כפי שהוזן.
- לפי נתוני ייבוא (`data/import`): כאשר `include_vat = true`, הסכום נשמר **נטו** (ללא מע״מ); `vat_rate` לכל חוזה (למשל 18).
- כאשר `include_vat` שונה מ-`true` — אין המרת מע״מ בתצוגה.

## מנגנון UI

- `RentDisplayProvider` + `RentDisplayToggle` («כולל מע״מ», ברירת מחדל מסומן).
- העדפה ב-`localStorage` (`nexestate.rentIncludesVat`).
- `src/lib/rentVat.ts` — חישוב תצוגה בלבד; **אין** שינוי ב-DB.

## מסכים מעודכנים (Phase 1 — PR #8)

- כותרת ברוקר — מתג «כולל מע״מ» (כולל מובייל), העדפה לפי `userId`.
- דשבורד בית — הכנסות + כרטיסי נכס מנוהלים.
- רשימת נכסים מנוהלים (`PropertiesPage`) — KPI הכנסה.
- Workspace נכס (`PropertyWorkspacePanels` — סקירה).
- יחידות (`UnitsPage`, `ManagedUnitsTable`, `PropertyUnitCards`).
- שוכרים וחוזים (`PropertyTenantsSection`).
- כרטיסי פרטים (`EntityDetailModal`).
- דוחות (`ReportsPage` — KPI + גרף).

## חריגים מכוונים

| מקום | סיבה |
|------|------|
| טפסי יצירה/עריכה (שכ״ד בחוזה) | הזנה **נטו** ל-DB; `include_vat` בחוזה חדש |
| תשלומים (`PaymentsPage`, סכומי גבייה) | סכום חשבונאי — לא משתנה ב-toggle |
| שוק/קונה/אדמין/דמו שיווקי | לא שכירות מנוהלת |
| נכס ללא חוזה פעיל | fallback לסכום יחידות **ללא** מע״מ (אין פרטי חוזה) |