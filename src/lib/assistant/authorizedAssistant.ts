import { currentBusinessClockLabel } from '../datetimeIl';

export type AssistantFacts = {
  activeLeases: number;
  overduePayments: number;
  overdueAmount: number;
  openTasks: number;
  expiringLeases: number;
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
  if (/חוז(ים|ה).*פעיל|active lease/.test(q) || /כמה חוזים/.test(q)) {
    return {
      answerHe: `יש ${facts.activeLeases} חוזים פעילים בנתונים שהחשבון מורשה לראות.`,
      usedFacts: ['activeLeases'],
      href: '/broker/leases',
      hrefLabel: 'מעבר לחוזים',
    };
  }
  if (/איחור|overdue|חוב/.test(q)) {
    return {
      answerHe: `יש ${facts.overduePayments} תשלומים באיחור בסך ${facts.overdueAmount.toLocaleString('he-IL')} ₪.`,
      usedFacts: ['overduePayments', 'overdueAmount'],
      href: '/broker/payments',
      hrefLabel: 'מעבר לתשלומים',
    };
  }
  if (/משימ/.test(q)) {
    return {
      answerHe: `יש ${facts.openTasks} משימות פתוחות.`,
      usedFacts: ['openTasks'],
      href: '/broker/tasks',
      hrefLabel: 'מעבר למשימות',
    };
  }
  if (/מסתיימ|פקיע|expir/.test(q)) {
    return {
      answerHe: `${facts.expiringLeases} חוזים מסתיימים בטווח הקרוב לפי הנתונים המורשים.`,
      usedFacts: ['expiringLeases'],
      href: '/broker/leases',
      hrefLabel: 'מעבר לחוזים',
    };
  }
  if (/ייבוא|מייבא|חוזה חדש|העלאת חוזה/.test(q)) {
    return {
      answerHe: 'אפשר להעלות חוזה, לבדוק את הפרטים שחולצו ולאשר שיוך לשוכר וליחידה. אין עדכון אוטומטי.',
      usedFacts: [],
      href: '/broker/lease-import',
      hrefLabel: 'מעבר לייבוא חוזים',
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
      'אפשר לשאול על התאריך והשעה, חוזים פעילים, תשלומים באיחור, משימות, חוזים שמסתיימים, ייבוא חוזה, חשבוניות או דוחות. אין כאן פעולה עסקית אוטומטית.',
    usedFacts: [],
  };
}
