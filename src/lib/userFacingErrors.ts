import { ServiceError } from './services/serviceHelpers';

/** שגיאת שליחת אשף שיווק — מחזירה מזהים להמשך מאותה רשומה (לא ליצור נכס כפול). */
export class MarketingSubmitError extends Error {
  readonly resume?: { propertyId?: string; listingId?: string };

  constructor(message: string, resume?: { propertyId?: string; listingId?: string }) {
    super(message);
    this.name = 'MarketingSubmitError';
    this.resume = resume;
  }
}

/** ממפה שגיאות טכניות להודעות בעברית — ללא חשיפת PostgreSQL/RLS למשתמש. */

export type UserFacingFailure = {
  message: string;
  /** האם הנתונים נשמרו לפני הכשל (לפי הקשר הקריאה). */
  savedPartially: boolean;
  retryable: boolean;
  /** לדיבוג פנימי בלבד — לא להציג ב-UI רגיל */
  debugCode?: string;
};

const DB_HINT = /violates not-null|violates row-level|duplicate key|marketing_listing_unit|rate_limited/i;

export function toUserFacingError(err: unknown, context: { savedPartially?: boolean } = {}): UserFacingFailure {
  const savedPartially = Boolean(context.savedPartially);
  const raw = err instanceof Error ? err.message : String(err);
  const code = err instanceof ServiceError ? err.code : undefined;

  if (code === 'AUTH' || /not auth|לא מחובר/i.test(raw)) {
    return {
      message: 'פג תוקף ההתחברות. התחברו מחדש ונסו שוב.',
      savedPartially: false,
      retryable: true,
      debugCode: code,
    };
  }

  if (/marketing_listing_unit_required|unit_not_available/i.test(raw)) {
    return {
      message:
        'לא ניתן לפרסם ללא יחידה זמינה. שמרו כטיוטה והשלימו שיווק יחידה, או צרו יחידה ראשית לנכס.',
      savedPartially,
      retryable: false,
      debugCode: code,
    };
  }

  if (DB_HINT.test(raw) || /PGRST|Postgres|JWT expired/i.test(raw)) {
    const publishMsg = savedPartially
      ? 'לא הצלחנו לפרסם את הנכס. הפרטים שהזנתם נשמרו, וניתן לנסות שוב.'
      : 'לא הצלחנו לשמור את הנכס. בדקו את החיבור ונסו שוב.';
    return {
      message: publishMsg,
      savedPartially,
      retryable: true,
      debugCode: code ?? 'DB',
    };
  }

  if (err instanceof ServiceError) {
    return {
      message: err.message,
      savedPartially,
      retryable: err.code === 'UPLOAD_FAILED' || err.code === 'VALIDATION',
      debugCode: err.code,
    };
  }

  return {
    message: savedPartially
      ? 'לא הצלחנו לפרסם את הנכס. הפרטים שהזנתם נשמרו, וניתן לנסות שוב.'
      : 'לא הצלחנו לשמור את הנכס. נסו שוב.',
    savedPartially,
    retryable: true,
    debugCode: 'UNKNOWN',
  };
}