import type { MarketingPerformanceTotals } from './services/marketingPerformanceService';

export type MarketingRecommendation = {
  id: string;
  title: string;
  detail: string;
  /** Human-readable evidence source for the recommendation rule. */
  source: string;
};

const MIN_VIDEO_STARTS = 20;
const MIN_VIEWS_FOR_CONTACT = 40;

/** Rules with explicit thresholds — no fabricated metrics or AI copy. */
export function buildMarketingRecommendations(t: MarketingPerformanceTotals): MarketingRecommendation[] {
  const out: MarketingRecommendation[] = [];

  if (t.videoStarts >= MIN_VIDEO_STARTS && t.videoCompletes === 0) {
    out.push({
      id: 'video-no-completes',
      title: 'יש התחלות סרטון ללא השלמות',
      detail: `נרשמו ${t.videoStarts} הפעלות וידאו ו-0 השלמות בטווח שנבחר. שקלו סרטון קצר יותר או פתיח חזק יותר.`,
      source: `סף: ≥${MIN_VIDEO_STARTS} הפעלות, 0 השלמות (אירועי marketing_listing_events)`,
    });
  }

  if (t.uniqueSessions >= MIN_VIEWS_FOR_CONTACT && t.contactClicks === 0 && t.leads === 0) {
    out.push({
      id: 'views-no-contact',
      title: 'צפיות ללא לחיצות «יצירת קשר»',
      detail: `${t.uniqueSessions} סשנים ייחודיים ללא לחיצה על יצירת קשר או לידים. בדקו מחיר, כותרת ותמונות ראשונות.`,
      source: `סף: ≥${MIN_VIEWS_FOR_CONTACT} סשנים ייחודיים, 0 contact ו-0 leads`,
    });
  }

  if (t.contactClicks >= 5 && t.leads === 0) {
    out.push({
      id: 'contact-no-leads',
      title: 'לחיצות יצירת קשר ללא לידים',
      detail: `${t.contactClicks} לחיצות על טופס לעומת 0 לידים שנשלחו — ייתכן שמבקרים פותחים ולא משלימים.`,
      source: 'סף: ≥5 אירועי contact, 0 לידים ב-CRM (source=marketing_listing)',
    });
  }

  if (t.videoStarts > 0 && t.videoCompletes > 0) {
    const rate = Math.round((t.videoCompletes / t.videoStarts) * 100);
    if (rate < 15 && t.videoStarts >= MIN_VIDEO_STARTS) {
      out.push({
        id: 'low-completion-rate',
        title: 'שיעור השלמת וידאו נמוך',
        detail: `כ-${rate}% מההפעלות מסתיימות כהשלמה (≥90% או סיום).`,
        source: 'חישוב: video_complete ÷ video_start באותה תקופה',
      });
    }
  }

  return out;
}