export type VisitorAssistantOption = {
  id: string;
  label: string;
  answer: string;
  keywords?: string[];
  link?: { to: string; label: string };
};

export const VISITOR_ASSISTANT_GREETING =
  'שלום — אני העוזר הציבורי של NexEstate (הנחיה אוטומטית, לא צ׳אט חי עם נציג). בחרו נושא או חפשו מילה.';

export const VISITOR_ASSISTANT_FALLBACK =
  'לא מצאתי תשובה מוכנה לנושא הזה. אפשר לשאול על הרשמה, פתרונות לפי תפקיד, פרסום מודעה או ליצור קשר בטופס.';

export const VISITOR_ASSISTANT_OPTIONS: VisitorAssistantOption[] = [
  {
    id: 'what-is',
    label: 'מה זה NexEstate?',
    keywords: ['nexestate', 'מה זה', 'פלטפורמה'],
    answer:
      'פלטפורמת נדל״ן לישראל: שוק ציבורי למודעות שפורסמו, כלים למתווכים ומשרדים, ניהול נכסים מורשה וחתימה דיגיטלית — בהתאם להרשאות.',
    link: { to: '/solutions', label: 'לכל דפי הפתרון' },
  },
  {
    id: 'who',
    label: 'למי הפלטפורמה מתאימה?',
    keywords: ['למי', 'קהל', 'תפקיד'],
    answer: 'מתווכים, משרדי תיווך, בעלי נכסים, מנהלי נכסים ורוכשים — לכל קהל יש דף פתרון נפרד.',
    link: { to: '/solutions', label: 'פתרונות לפי תפקיד' },
  },
  {
    id: 'broker',
    label: 'יכולות למתווכים',
    keywords: ['מתווך', 'crm', 'לידים'],
    answer: 'CRM, לידים, מודעות שיווק, שיתוף נכסים וחתימה דיגיטלית — לפי הרשאות חשבון.',
    link: { to: '/solutions/brokers', label: 'פתרון למתווכים' },
  },
  {
    id: 'agency',
    label: 'יכולות למשרדי תיווך',
    keywords: ['משרד', 'צוות', 'סוכנות'],
    answer: 'פרופיל משרד, הזמנות צוות בהסכמה וניהול הרשאות.',
    link: { to: '/solutions/agencies', label: 'פתרון למשרד' },
  },
  {
    id: 'manager',
    label: 'ניהול נכסים / בעלים',
    keywords: ['מנהל', 'בעל', 'שוכר', 'יחידות'],
    answer: 'ניהול יחידות, שוכרים ומשימות רק לנכסים שיש לכם גישה אליהם — ללא חשיפת נתונים פרטיים לציבור.',
    link: { to: '/solutions/owners', label: 'לבעלי נכסים' },
  },
  {
    id: 'buyer',
    label: 'רוכשי נכסים',
    keywords: ['קונה', 'רוכש', 'שיתוף'],
    answer: 'לאחר שיתוף מורשה ממתווך או בעלים תראו נכסים בדשבורד הקונה.',
    link: { to: '/solutions/buyers', label: 'פתרון לרוכשים' },
  },
  {
    id: 'publish',
    label: 'איך מפרסמים מודעה?',
    keywords: ['פרסום', 'מודעה', 'להעלות'],
    answer: 'נדרשת הרשמה והתחברות. לאחר מכן ניתן ליצור מודעה ולפרסם לשוק בהתאם לכללי הפרסום.',
    link: { to: '/register', label: 'הרשמה' },
  },
  {
    id: 'demo',
    label: 'הדגמה או ייעוץ מוצר',
    keywords: ['הדגמה', 'דמו', 'פגישה'],
    answer: 'ניתן לבקש הדגמה או מידע בטופס הציבורי — ללא חשבון חובה.',
    link: { to: '/contact?type=demo', label: 'בקשת הדגמה' },
  },
  {
    id: 'pricing',
    label: 'מחירים ומסלולים',
    keywords: ['מחיר', 'מנוי', 'תשלום'],
    answer: 'אין מחירון מנוי סופי באתר בשלב זה. לפנייה או בקשת הדגמה השאירו פרטים בטופס יצירת הקשר.',
    link: { to: '/contact', label: 'טופס צור קשר' },
  },
  {
    id: 'support',
    label: 'תמיכה לאחר התחברות',
    keywords: ['תמיכה', 'בעיה', 'טכני'],
    answer:
      'משתמשים מחוברים יכולים לפתוח פניית תמיכה בהגדרות. זו הודעה אסינכרונית — לא צ׳אט חי.',
    link: { to: '/login?next=%2Fbroker%2Fsettings%3Ftab%3Dsupport', label: 'התחברות לתמיכה' },
  },
];

export function matchVisitorAssistantQuery(query: string): VisitorAssistantOption | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  for (const opt of VISITOR_ASSISTANT_OPTIONS) {
    if (opt.label.includes(q) || opt.id.includes(q)) return opt;
    for (const kw of opt.keywords ?? []) {
      if (q.includes(kw.toLowerCase()) || kw.toLowerCase().includes(q)) return opt;
    }
  }
  return null;
}