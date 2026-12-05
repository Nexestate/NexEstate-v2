# תצוגת שכ״ד ומע״מ

## אחסון ב-DB

- `leases.monthly_rent` — סכום חוזה כפי שהוזן.
- לפי נתוני ייבוא (`data/import`): כאשר `include_vat = true`, הסכום נשמר **נטו** (ללא מע״מ); `vat_rate` לכל חוזה (למשל 18).
- כאשר `include_vat` שונה מ-`true` — אין המרת מע״מ בתצוגה.

## מנגנון UI

- `RentDisplayProvider` + `RentDisplayToggle` («כולל מע״מ», ברירת מחדל מסומן).
- העדפה ב-`localStorage` (`nexestate.rentIncludesVat`).
- `src/lib/rentVat.ts` — חישוב תצוגה בלבד; **אין** שינוי ב-DB.

## מסכים מעודכנים (Phase 1)

- דשבורד בית (הכנסות חודשיות מהחוזים).
- שוכרים וחוזים (`PropertyTenantsSection`).
- כרטיסי פרטים (`EntityDetailModal` — יחידה/חוזה).

מסכים נוספים עם `monthlyIncome` מסוכם מנכס (למשל כרטיס נכס) עדיין מבוססים סכום גולמי מ-sidebar — יטופל בהמשך עם פירוט חוזים לכל נכס.