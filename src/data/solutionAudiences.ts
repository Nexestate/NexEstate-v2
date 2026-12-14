import type { LucideIcon } from 'lucide-react';
import { Building2, Heart, Home, Store, Users } from 'lucide-react';

export type SolutionScreenshot = {
  src: string;
  alt: string;
  caption: string;
};

export type SolutionAudience = {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  heroSubtitle: string;
  icon: LucideIcon;
  pains: string[];
  workflows: string[];
  capabilities: string[];
  benefits: string[];
  faqs: { q: string; a: string }[];
  screenshots: SolutionScreenshot[];
  audienceLabel: string;
  ctaLabel: string;
};

export const SOLUTION_AUDIENCES: SolutionAudience[] = [
  {
    slug: 'brokers',
    audienceLabel: 'מתווכים עצמאיים',
    title: 'פלטפורמה לניהול עסק התיווך שלך',
    metaTitle: 'פתרון למתווכים | NexEstate',
    metaDescription:
      'CRM, לידים, מודעות שיווק, חתימה דיגיטלית ודף מתווך ציבורי — בכלי אחד מותאם לשוק הישראלי.',
    heroSubtitle: 'לוח בקרה, לידים, שיווק וביצועים — מבוסס יכולות קיימות במוצר.',
    icon: Users,
    ctaLabel: 'הרשמה כמתווך',
    pains: [
      'מעקב לידים מפוזר בין וואטסאפ, מייל וגיליונות',
      'קושי לפרסם נכס ולמדוד פניות אמיתיות (ליד מול לחיצת יצירת קשר)',
      'הסכמי תיווך על נייר וחתימות מאוחרות',
    ],
    workflows: [
      'ייבוא ליד → משימת מעקב → מודעת שיווק מפורסמת',
      'צפייה במדדי מודעה בלוח ביצועי שיווק (סשנים, לידים, סרטון)',
      'יצירת קישור חתימה דיגיטלית ללקוח',
    ],
    capabilities: [
      'לוח בקרה ו-CRM (לידים, משימות, לקוחות)',
      'מודעות שיווק ודף מתווך `/agent/:slug`',
      'חתימה דיגיטלית והסכמי תיווך',
    ],
    benefits: [
      'מקום אחד לניהול יומיומי',
      'מדידה שמבדילה ליד אמיתי מלחיצת קשר',
      'חתימה מהנייד ללא אפליקציה נפרדת ללקוח',
    ],
    faqs: [
      {
        q: 'האם יש מכסת סוכנים?',
        a: 'המערכת תומכת במשרדים וצוותים; פרטי מנוי מסחרי טרם פורסמו — ראו רישום החלטות בעלים.',
      },
      {
        q: 'האם מודעה ציבורית אוטומטית?',
        a: 'מודעה מפורסמת רק לאחר פרסום מפורש בשירות השיווק; אין פרסום סמוי של נכסים פרטיים.',
      },
    ],
    screenshots: [
      {
        src: '/landing/solutions/brokers-dashboard.png',
        alt: 'לוח בקרה למתווך — צילום מסך מהסביבה המקומית',
        caption: 'לוח בקרה (נתוני הדגמה מקומית)',
      },
      {
        src: '/landing/solutions/brokers-leads.png',
        alt: 'מסך לידים — צילום מסך מהמוצר',
        caption: 'ניהול לידים',
      },
      {
        src: '/landing/solutions/brokers-marketing-performance.png',
        alt: 'ביצועי שיווק למודעה',
        caption: 'מדדי שיווק (לידים מול לחיצות)',
      },
    ],
  },
  {
    slug: 'agencies',
    audienceLabel: 'משרדי תיווך',
    title: 'ניהול צוות ומיתוג משרד',
    metaTitle: 'פתרון למשרדי תיווך | NexEstate',
    metaDescription:
      'פרופיל משרד ציבורי, ניהול חברי צוות בהסכמה, והפרדה בין הרשאות בעלים וסוכנים.',
    heroSubtitle: 'הזמנות לצוות, הסכמה לתצוגה ציבורית ופרופיל משרד.',
    icon: Building2,
    ctaLabel: 'פתיחת חשבון משרד',
    pains: [
      'סוכנים מופיעים באתר לפני שנתנו הסכמה',
      'הזמנות צוות ללא מעקב סטטוס',
      'מיתוג משרד מפוזר בין פרופילים אישיים',
    ],
    workflows: [
      'בעל המשרד מזמין סוכן → הסוכן מאשר או דוחה בהגדרות',
      'בחירת תצוגה בפרופיל ציבורי של המשרד',
      'ניהול תפקידים (בעלים / מנהל / סוכן)',
    ],
    capabilities: [
      'פרופיל משרד `/agency/:slug`',
      'הזמנות חברי משרד והסכמה (`respond_agency_invite`)',
      'הפרדת הרשאות ניהול משרד',
    ],
    benefits: [
      'שליטה על מי מוצג בצוות הציבורי',
      'מסלול הזמנה ברור לסוכן חדש',
      'מיתוג אחיד לדף המשרד',
    ],
    faqs: [
      {
        q: 'האם סוכן מוצג לפני אישור?',
        a: 'לא — תצוגה ציבורית דורשת סטטוס פעיל והסכמה לתצוגה כפי שמוגדר במערכת.',
      },
    ],
    screenshots: [
      {
        src: '/landing/solutions/agencies-team.png',
        alt: 'דף משרד ציבורי עם צוות',
        caption: 'פרופיל משרד וצוות (הדגמה מקומית)',
      },
      {
        src: '/landing/solutions/agencies-invite.png',
        alt: 'הזמנה ממתינה באזור האישי',
        caption: 'הזמנה ממתינה לאישור סוכן',
      },
    ],
  },
  {
    slug: 'owners',
    audienceLabel: 'בעלי נכסים',
    title: 'שקיפות על נכסים ושוכרים',
    metaTitle: 'פתרון לבעלי נכסים | NexEstate',
    metaDescription:
      'ניהול יחידות, שוכרים וחוזים; שיתוף נכס עם הרשאות לצופים מורשים.',
    heroSubtitle: 'למי שמנהל נכסים בעצמו או דרך מתווך/מנהל מורשה.',
    icon: Home,
    ctaLabel: 'הרשמה כבעל נכס',
    pains: [
      'חוזים ותשלומים מפוזרים',
      'שיתוף מידע עם שותפים ללא שליטה בהרשאות',
      'קושי לראות תמונת מצב על תפוסה',
    ],
    workflows: [
      'הגדרת נכס ויחידות → שוכרים וחוזים',
      'שיתוף נכס לצופה/עורך מורשה',
      'מעקב משימות והתראות על חוזים',
    ],
    capabilities: ['עץ נכסים מנוהלים', 'שיתוף נכס עם רמות הרשאה', 'דוחות תפוסה והכנסות (במסגרת הנכסים שלך)'],
    benefits: ['שליטה על מי רואה מה', 'מקום אחד לחוזים ויחידות', 'התראות במערכת'],
    faqs: [
      {
        q: 'האם בעלים רואה נכסים של אחרים?',
        a: 'לא — גישה מוגבלת לנכסים שבבעלותך או ששותפו אליך במפורש.',
      },
    ],
    screenshots: [
      {
        src: '/landing/solutions/owners-properties.png',
        alt: 'רשימת נכסים מנוהלים',
        caption: 'נכסים מנוהלים (הדגמה מקומית)',
      },
    ],
  },
  {
    slug: 'managers',
    audienceLabel: 'מנהלי נכסים',
    title: 'תפעול יומיומי במקום אחד',
    metaTitle: 'פתרון למנהלי נכסים | NexEstate',
    metaDescription: 'שוכרים, חוזים, משימות והתראות לנכסים שמורשים לך לנהל.',
    heroSubtitle: 'למי שקיבל הרשאות ניהול מבעל הנכס או מהמשרד.',
    icon: Store,
    ctaLabel: 'כניסה למנהלים',
    pains: ['משימות תחזוקה ללא מעקב', 'חוסר סנכרון בין שוכרים למודעות שיווק'],
    workflows: ['משימה מתוזמנת → התראה → סימון בוצע', 'גישה לשוכרים וחוזים בנכס מורשה'],
    capabilities: ['משימות והתראות', 'שוכרים וחוזים', 'גישה מבוססת RLS לנכסים מורשים'],
    benefits: ['פחות דברים שנשכחים', 'הרשאות מדויקות לפי נכס'],
    faqs: [
      {
        q: 'מי מגדיר את ההרשאות?',
        a: 'בעל הנכס או בעל המשרד — לא ניתן לראות נכסים שלא הוקצו לך.',
      },
    ],
    screenshots: [
      {
        src: '/landing/solutions/managers-tasks.png',
        alt: 'מסך משימות',
        caption: 'משימות והתראות (הדגמה מקומית)',
      },
    ],
  },
  {
    slug: 'buyers',
    audienceLabel: 'קונים ושוכרים',
    title: 'נכסים ששותפו איתך במקום אחד',
    metaTitle: 'פתרון לקונים ושוכרים | NexEstate',
    metaDescription: 'צפייה בנכסים ששיתפו איתך מתווך או בעלים — ללא חשיפה לנכסים שלא שותפו.',
    heroSubtitle: 'דשבורד קונה: נכסים משותפים, מועדפים (בפיתוח מוגבל) והתראות.',
    icon: Heart,
    ctaLabel: 'הרשמה כקונה',
    pains: ['קישורי וואטסאפ אבודים', 'אין מקום מרכזי לנכסים שקיבלת לצפייה'],
    workflows: ['מתווך משתף נכס → קונה נרשם → מקבל גישה מוגבלת לפי הרשאה'],
    capabilities: ['נכסים ששותפו', 'התראות', 'חיפוש/מועדפים — לפי יכולות פעילות במוצר'],
    benefits: ['גישה מסודרת לנכסים ששותפו', 'הרשאות צפייה ברורות'],
    faqs: [
      {
        q: 'האם רואים את כל השוק?',
        a: 'לא — רק נכסים ששותפו אליך או מודעות ציבוריות בשוק הפתוח.',
      },
    ],
    screenshots: [
      {
        src: '/landing/solutions/buyers-dashboard.png',
        alt: 'לוח בקרה לקונה',
        caption: 'דשבורד קונה (הדגמה מקומית)',
      },
    ],
  },
];

export function solutionBySlug(slug: string): SolutionAudience | undefined {
  return SOLUTION_AUDIENCES.find((s) => s.slug === slug);
}