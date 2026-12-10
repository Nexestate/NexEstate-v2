# נכס מנוהל — הפרדת סטטוסים

| מושג | אחסון | משמעות |
|------|--------|--------|
| ניהול תפעולי | `description` + מטא `managementStatus` | קליטה / פעיל / תחזוקה |
| תפעול | מטא `operationalStatus` | בתפעול / שיפוץ |
| תפוסה | יחידות + `occupancyTargetPercent` במטא | לא שדה `properties.status` |
| שיווק | `marketing_listings` או `featured`+`for_sale/for_rent` | **לא** אוטומטי מיצירת נכס |
| פרטיות | `visibility: private` (ברירת מחדל באשף) | ללא חיפוש ציבורי |
| סכימה ישנה | `properties.status` + מטא `legacySchemaStatus` | ברירת מחדל `rented` — לא מציין פרסום |
| פיננסים (הערכות) | `price` + מטא `expectedMonthlyRent` וכו' | **ללא** חיובים אוטומטיים |
| הרשאות | `property_shares` / `pending_invites` | RLS בשרת |

מטא-נתונים נשמרים בעמודת `properties.description` בשרת (סמן `<!--nexestate:managed:...-->`).