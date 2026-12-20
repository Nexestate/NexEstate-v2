import { currentBusinessClockLabel } from '../datetimeIl';

export type AssistantFacts = {
  activeLeases: number;
  overduePayments: number;
  overdueAmount: number;
  openTasks: number;
  expiringLeases: number;
  vacantUnits: number;
  unitsBecomingVacant: number;
  expectedContractIncome6m: number;
  depositsRecorded: number;
  openMaintenance: number;
  rentChangePercent: number | null;
  rentChangePairs: number;
};

export type AssistantAnswer = {
  answerHe: string;
  usedFacts: Array<keyof AssistantFacts>;
  href?: string;
  hrefLabel?: string;
};

/** Rule-based answers over data the signed-in user already loaded. No external AI. */
export function answerAuthorizedQuestion(question: string, facts: AssistantFacts): AssistantAnswer {
  const q = question.trim().toLowerCase();
  if (!q) {
    return { answerHe: 'כתבו שאלה על החוזים, התשלומים או המשימות שלכם.', usedFacts: [] };
  }
  if (/תאריך|שעה|עכשיו|היום|timezone|asia\/jerusalem/.test(q)) {
    return {
      answerHe: `השעה העסקית כעת היא ${currentBusinessClockLabel()} לפי אזור הזמן Asia/Jerusalem.`,
      usedFacts: [],
    };
  }
  if (/attention|what needs|requires attention/.test(q) || /מה דורש|תשומת ליבי|דורש טיפול היום/.test(q)) {
    const parts: string[] = [];
    if (facts.expiringLeases > 0) parts.push(`${facts.expiringLeases} חוזים מסתיימים`);
    if (facts.overduePayments > 0) parts.push(`${facts.overduePayments} תשלומים באיחור`);
    if (facts.openMaintenance > 0) parts.push(`${facts.openMaintenance} קריאות שירות`);
    if (facts.openTasks > 0) parts.push(`${facts.openTasks} משימות`);
    return {
      answerHe:
        parts.length > 0
          ? `היום כדאי לטפל ב: ${parts.join(' · ')}.`
          : 'אין סעיפים דחופים בנתונים המורשים — בדקו דוחות לפרטים.',
      usedFacts: ['expiringLeases', 'overduePayments', 'openMaintenance', 'openTasks'],
      href: '/broker/actions',
      hrefLabel: 'מרכז פעולות',
    };
  }
  if (/חוז(ים|ה).*פעיל|active lease/.test(q) || /כמה חוזים/.test(q)) {
    return {
      answerHe: `יש ${facts.activeLeases} חוזים פעילים בנתונים שהחשבון מורשה לראות.`,
      usedFacts: ['activeLeases'],
      href: '/broker/leases',
      hrefLabel: 'מעבר לחוזים',
    };
  }
  if (/איחור|overdue|חוב|פיגור/.test(q)) {
    return {
      answerHe: `יש ${facts.overduePayments} תשלומים באיחור בסך ${facts.overdueAmount.toLocaleString('he-IL')} ₪.`,
      usedFacts: ['overduePayments', 'overdueAmount'],
      href: '/broker/payments',
      hrefLabel: 'מעבר לתשלומים',
    };
  }
  if (/משימ/.test(q) && !/תחזוק|קריא/.test(q)) {
    return {
      answerHe: `יש ${facts.openTasks} משימות פתוחות.`,
      usedFacts: ['openTasks'],
      href: '/broker/tasks',
      hrefLabel: 'מעבר למשימות',
    };
  }
  if (/מסתיימ|פקיע|expir|בקרוב/.test(q) && /חוז/.test(q)) {
    return {
      answerHe: `${facts.expiringLeases} חוזים מסתיימים בטווח הקרוב לפי הנתונים המורשים.`,
      usedFacts: ['expiringLeases'],
      href: '/broker/leases',
      hrefLabel: 'מעבר לחוזים',
    };
  }
  if (/ערבות|פיקדון|ערבויות/.test(q)) {
    return {
      answerHe:
        facts.depositsRecorded > 0
          ? `יש ${facts.depositsRecorded} פיקדונות רשומים בחוזים המורשים. אין במערכת מועד פקיעת ערבות מאושר, ולכן לא ניתן לסמן ערבות לחידוש בלי נתון זה.`
          : 'לא נמצאו פיקדונות רשומים בחוזים המורשים. אין במערכת מועד פקיעת ערבות מאושר.',
      usedFacts: ['depositsRecorded'],
      href: '/broker/leases',
      hrefLabel: 'מעבר לחוזים',
    };
  }
  if (/הכנסה.*צפוי|הכנסות הצפויות|תחזית הכנסה/.test(q)) {
    return {
      answerHe: `ההכנסה החוזית הצפויה ל-6 חודשים היא ${facts.expectedContractIncome6m.toLocaleString('he-IL')} ₪. זו אינה הכנסה שהתקבלה בפועל ואינה תחזית מחידוש שלא אושר.`,
      usedFacts: ['expectedContractIncome6m'],
      href: '/broker/reports',
      hrefLabel: 'מעבר לדוחות',
    };
  }
  if (/השתנו דמי|שינוי.*שכיר|אחוז.*שכיר/.test(q)) {
    if (facts.rentChangePercent == null || facts.rentChangePairs === 0) {
      return {
        answerHe: 'אין מספיק חוזים עוקבים לאותה יחידה כדי לחשב שינוי בדמי השכירות. לא מומצא אחוז שינוי.',
        usedFacts: ['rentChangePairs'],
        href: '/broker/reports',
        hrefLabel: 'מעבר לדוחות',
      };
    }
    return {
      answerHe: `לפי ${facts.rentChangePairs} זוגות חוזים עוקבים באותה יחידה, השינוי הממוצע הוא ${facts.rentChangePercent.toFixed(1)}%. זה חישוב מחוזים שמורים, לא מתקבולים.`,
      usedFacts: ['rentChangePercent', 'rentChangePairs'],
      href: '/broker/reports',
      hrefLabel: 'מעבר לדוחות',
    };
  }
  if (/יתפנ|פנויות|יחידות.*פנו|להתפנות/.test(q)) {
    return {
      answerHe: `יש ${facts.vacantUnits} יחידות פנויות כעת, ו-${facts.unitsBecomingVacant} יחידות עם חוזה שמסתיים בטווח הקרוב. סטטוס היחידה לא משתנה אוטומטית.`,
      usedFacts: ['vacantUnits', 'unitsBecomingVacant'],
      href: '/broker/properties',
      hrefLabel: 'מעבר לנכסים',
    };
  }
  if (/תחזוק|קריא(ה|ות) שירות/.test(q)) {
    return {
      answerHe: `יש ${facts.openMaintenance} קריאות שירות פתוחות בנכסים המורשים.`,
      usedFacts: ['openMaintenance'],
      href: '/broker/properties',
      hrefLabel: 'מעבר לנכסים',
    };
  }
  if (/ייבוא|מייבא|חוזה חדש|העלאת חוזה/.test(q)) {
    return {
      answerHe: 'אפשר להעלות חוזה, לבדוק את הפרטים שחולצו ולאשר שיוך לשוכר וליחידה. אין עדכון אוטומטי.',
      usedFacts: [],
      href: '/broker/lease-import',
      hrefLabel: 'מעבר לייבוא חוזה',
    };
  }
  if (/חשבונית|הוצאה/.test(q)) {
    return {
      answerHe: 'חשבוניות נקלטו כטיוטה וממתינות לאישור אנושי לפני שיוך הוצאה.',
      usedFacts: [],
      href: '/broker/invoices',
      hrefLabel: 'מעבר לחשבוניות',
    };
  }
  if (/דוח|תפוסה|תזרים/.test(q)) {
    return {
      answerHe: 'בדוחות אפשר לראות הכנסות, תפוסה ותזרים לפי ההרשאות של החשבון.',
      usedFacts: [],
      href: '/broker/reports',
      hrefLabel: 'מעבר לדוחות',
    };
  }
  return {
    answerHe:
      'אפשר לשאול על התאריך והשעה, חוזים פעילים, תשלומים באיחור, משימות, חוזים שמסתיימים, פיקדונות, הכנסה חוזית צפויה, שינוי שכירות, יחידות פנויות, קריאות שירות, ייבוא חוזה, חשבוניות או דוחות. אין כאן פעולה עסקית אוטומטית.',
    usedFacts: [],
  };
}
