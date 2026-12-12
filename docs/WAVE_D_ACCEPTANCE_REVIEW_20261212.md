# Wave D — סקירת קבלה (12.12.2026)

**בסיס:** `/broker/marketing-performance`, RPC `my_marketing_listing_performance(p_since)` (`20261223110000`), `record_marketing_listing_event`, `marketingPerformanceService.ts`.
**מסקנה:** **בוצע חלקית.** הבסיס אמין: נתונים אמיתיים בלבד, ליד שונה מלחיצה, בידוד לפי מתווך ושיעור המרה רק מ-30 צפיות. 9 מתוך 15 קריטריוני הקבלה חסרים או חלקיים. אין להציג את הגל כ«הושלם».

## קריטריונים

| קריטריון | מצב | ראיה / פער |
|----------|-----|------------|
| צפיות | ✅ | `listing_view` מדף המודעה ומ-Reels |
| צפיות ייחודיות | ⚠️ חלקי | `listing_view` עובר דה-דופ של 24 שעות לפי סשן. המספר המוצג הוא «סשן-יום», לא צופים ייחודיים ולא סך צפיות. חסר `count(DISTINCT session_key)` |
| התחלות וידאו | ✅ | `video_start` בדף המודעה וב-Reels |
| השלמות וידאו | ❌ | סוג האירוע `video_complete` קיים בסכמה אבל לא נשלח מאף נגן (אין `onEnded`) |
| שיעור השלמה | ❌ | תלוי בהשלמות |
| מועדפים | ❌ | `favorite` נרשם רק ב-Reels ולא מוחזר מה-RPC. מועדפי קונים (`favoritesService`) לא נספרים |
| שיתופים | ⚠️ חלקי | מוצג, אבל נרשם רק ב-Reels. בדף המודעה הציבורי אין כפתור שיתוף שמתועד |
| לחיצות «יצירת קשר» | ✅ | `contact` (דף מודעה + Reels); לא נספר כליד |
| פניות | ⚠️ חלקי | `lead_submit` קיים בסכמה; כל פנייה היא ליד CRM (דה-דופ 24 שעות לטלפון). פניות שנחסמו בדה-דופ לא נספרות בנפרד |
| לידים ב-CRM | ✅ | `leads.source = 'marketing_listing'` |
| מסנני תאריכים | ⚠️ חלקי | 7/30/90 ימים בלבד; אין טווח מותאם |
| השוואה לתקופה קודמת | ❌ | ה-RPC מקבל רק `p_since`, בלי `p_until` |
| ביצועים לפי מודעה | ✅ | טבלה לפי מודעה |
| ביצועי משרד | ❌ | ההיקף הוא מודעות המתווך בלבד (`broker_id = auth.uid()`). אין צבירה למנהל משרד (Wave B+ `agency_can_manage`) |
| המלצות מבוססות ראיות | ❌ | אין. נדרש סף נתונים מינימלי ומקור מוצג לכל המלצה |
| ללא נתוני דמו | ✅ | מצב ריק כן; `wave-d-marketing-performance.spec.ts` |

## השלמה מוצעת (לפי סדר)

1. **מדידה:**
   - `video_complete` מנגני `PublicMarketingListingPage` ו-`PropertyReelsPage` (`onEnded`, או 90% מהמשך).
   - `share` ו-`favorite` בדף המודעה הציבורי.
   - `lead_submit` כאירוע.
   - אין צורך בשינוי סכמה: כל הסוגים כבר מותרים.
2. **RPC v2:**
   - `my_marketing_listing_performance(p_since, p_until)` מחזיר בנוסף: `unique_sessions` (`DISTINCT session_key`), `video_completes`, `favorites`, `lead_submits`.
   - השוואה: קריאה שנייה לתקופה הקודמת באותו אורך.
3. **משרד:** `agency_marketing_performance(p_agency, p_since, p_until)`:
   - SECURITY DEFINER עם `agency_can_manage`.
   - צבירה לפי מתווך, רק עבור חברים `active` שהסכימו.
   - ללא פרטי לידים, ספירות בלבד.
4. **המלצות:** כללים קבועים ושקופים, כל אחד עם סף ומקור. לדוגמה: «יש התחלות וידאו אך 0 השלמות ב-N≥20». ללא AI וללא הבטחות.
5. **QA:** הרחבת `wave-d-marketing-performance.spec.ts` לכל מדד, לטווח ולהשוואה, ולבידוד בין משרדים.

**לא מבוצע כעת:** ההשלמה דורשת מיגרציה (RPC חדש) ושינויי נגן. היא תתוכנן כ-PR נפרד אחרי Checkpoint B.
