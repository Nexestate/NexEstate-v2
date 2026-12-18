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
};

/** Rule-based answers over data the signed-in user already loaded. No external AI. */
export function answerAuthorizedQuestion(question: string, facts: AssistantFacts): AssistantAnswer {
  const q = question.trim().toLowerCase();
  if (!q) {
    return { answerHe: 'כתבו שאלה על החוזים, התשלומים או המשימות שלכם.', usedFacts: [] };
  }
  if (/חוז(ים|ה).*פעיל|active lease/.test(q) || /כמה חוזים/.test(q)) {
    return {
      answerHe: `יש ${facts.activeLeases} חוזים פעילים בנתונים שהחשבון מורשה לראות.`,
      usedFacts: ['activeLeases'],
    };
  }
  if (/איחור|overdue|חוב/.test(q)) {
    return {
      answerHe: `יש ${facts.overduePayments} תשלומים באיחור בסך ${facts.overdueAmount.toLocaleString('he-IL')} ₪.`,
      usedFacts: ['overduePayments', 'overdueAmount'],
    };
  }
  if (/משימ/.test(q)) {
    return {
      answerHe: `יש ${facts.openTasks} משימות פתוחות.`,
      usedFacts: ['openTasks'],
    };
  }
  if (/מסתיימ|פקיע|expir/.test(q)) {
    return {
      answerHe: `${facts.expiringLeases} חוזים מסתיימים בטווח הקרוב לפי הנתונים המורשים.`,
      usedFacts: ['expiringLeases'],
    };
  }
  return {
    answerHe:
      'אפשר לשאול על מספר חוזים פעילים, תשלומים באיחור, משימות פתוחות או חוזים שמסתיימים. אין כאן פעולה עסקית אוטומטית.',
    usedFacts: [],
  };
}
