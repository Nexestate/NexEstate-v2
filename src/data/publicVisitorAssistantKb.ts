export type VisitorAssistantOption = {
  id: string;
  label: string;
  answer: string;
  keywords?: string[];
  link?: { to: string; label: string };
};

export const VISITOR_ASSISTANT_TITLE = 'העוזר הדיגיטלי של NexEstate';

export const VISITOR_ASSISTANT_SUBTITLE = 'מענה אוטומטי לשאלות נפוצות';

export const VISITOR_ASSISTANT_GREETING =
  'שלום! איך אפשר לעזור לכם היום? אשמח לספר לכם על NexEstate ולעזור לכם למצוא את הפתרון המתאים.';

export const VISITOR_ASSISTANT_FALLBACK =
  'לא מצאתי תשובה מוכנה לנושא הזה. אפשר לבחור נושא מוצע, לחפש מילה אחרת, או להשאיר פנייה מהירה.';

/** Primary suggested topics shown first in the assistant. */
export const VISITOR_ASSISTANT_SUGGESTED_TOPICS: VisitorAssistantOption[] = [
  {
    id: 'publish-property',
    label: 'אני רוצה לפרסם נכס',
    keywords: ['פרסם', 'פרסום', 'מודעה', 'להעלות נכס'],
    answer:
      'כדי לפרסם מודעה לשוק הציבורי נדרשת הרשמה והתחברות. לאחר מכן יוצרים מודעה ומפרסמים במפורש — לפי כללי הפרסום.',
    link: { to: '/register', label: 'להרשמה ופרסום' },
  },
  {
    id: 'find-property',
    label: 'אני מחפש נכס',
    keywords: ['מחפש', 'חיפוש', 'דירה', 'שוק'],
    answer: 'בשוק הציבורי מוצגות רק מודעות שפורסמו במפורש. אפשר לחפש לפי סוג עסקה, קטגוריה ועיר.',
    link: { to: '/market', label: 'לשוק הנכסים' },
  },
  {
    id: 'broker-agency',
    label: 'אני מתווך או בעל משרד תיווך',
    keywords: ['מתווך', 'משרד', 'crm', 'סוכנות'],
    answer:
      'למתווכים ומשרדים יש דפי פתרון נפרדים: CRM, לידים, מודעות, שיתוף וחתימה דיגיטלית — לפי הרשאות חשבון.',
    link: { to: '/solutions/brokers', label: 'פתרון למתווכים' },
  },
  {
    id: 'manage-assets',
    label: 'אני רוצה לנהל את הנכסים שלי',
    keywords: ['ניהול', 'בעל נכס', 'שוכר', 'יחידות'],
    answer:
      'ניהול יחידות, שוכרים ומשימות זמין לנכסים שיש לכם גישה אליהם — בלי לחשוף נתונים פרטיים לציבור.',
    link: { to: '/solutions/owners', label: 'לבעלי נכסים' },
  },
  {
    id: 'how-register',
    label: 'איך נרשמים למערכת?',
    keywords: ['הרשמה', 'נרשם', 'חשבון', 'להירשם'],
    answer: 'נרשמים בדף ההרשמה, בוחרים תפקיד מתאים, ואז ניתן לגשת לדשבורד לפי ההרשאות.',
    link: { to: '/register', label: 'דף הרשמה' },
  },
  {
    id: 'need-more-help',
    label: 'אני צריך עזרה נוספת',
    keywords: ['עזרה', 'תמיכה', 'פנייה', 'צור קשר'],
    answer:
      'אפשר להשאיר פנייה מהירה כאן בעוזר, לפתוח את מרכז העזרה הציבורי, או להתחבר לתמיכה אישית בחשבון.',
    link: { to: '/help', label: 'למרכז העזרה' },
  },
];

export const VISITOR_ASSISTANT_OPTIONS: VisitorAssistantOption[] = [
  ...VISITOR_ASSISTANT_SUGGESTED_TOPICS,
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
    id: 'pricing',
    label: 'מחירים ומסלולים',
    keywords: ['מחיר', 'מנוי', 'תשלום', 'מודל מנוי מסחרי'],
    answer: 'אין מחירון מנוי סופי באתר בשלב זה. לפנייה או בקשת הדגמה השאירו פרטים בטופס יצירת הקשר.',
    link: { to: '/contact?type=demo&from=assistant', label: 'בקשת הדגמה' },
  },
  {
    id: 'demo',
    label: 'הדגמה או ייעוץ מוצר',
    keywords: ['הדגמה', 'דמו', 'פגישה'],
    answer: 'ניתן לבקש הדגמה או מידע בטופס הציבורי — ללא חשבון חובה.',
    link: { to: '/contact?type=demo&from=assistant', label: 'בקשת הדגמה' },
  },
  {
    id: 'support',
    label: 'תמיכה לאחר התחברות',
    keywords: ['תמיכה', 'בעיה', 'טכני'],
    answer: 'משתמשים מחוברים פותחים פניית תמיכה בהגדרות החשבון. זו הודעה אסינכרונית — לא צ׳אט חי.',
    link: { to: '/help#personal-support', label: 'תמיכה אישית' },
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

export function visitorAssistantOptionById(id: string): VisitorAssistantOption | null {
  return VISITOR_ASSISTANT_OPTIONS.find((o) => o.id === id) ?? null;
}
