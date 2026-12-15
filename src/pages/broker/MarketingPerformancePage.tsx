import {
  BarChart3,
  Eye,
  MousePointerClick,
  PlayCircle,
  Target,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KpiSection } from "../../components/dashboard/KpiSection";
import { StatCard } from "../../components/dashboard/StatCard";
import { Badge } from "../../components/ui/Badge";
import { Card, CardContent } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageLoader } from "../../components/ui/PageLoader";
import { useSetPageHeader } from "../../contexts/PageHeaderContext";
import { useAsyncData } from "../../hooks/useAsyncData";
import { buildMarketingRecommendations } from "../../lib/marketingRecommendations";
import { cn } from "../../lib/utils";
import {
  PERFORMANCE_PERIODS,
  fetchMyMarketingPerformance,
  leadRatePer100Views,
  periodDelta,
  sumPerformance,
  type PerformancePeriodDays,
} from "../../lib/services/marketingPerformanceService";

const STATUS_LABELS: Record<string, string> = {
  draft: "טיוטה",
  ready: "מוכנה לפרסום",
  published: "מפורסמת",
  paused: "מושהית",
  sold: "נמכר",
  rented: "הושכר",
};

const METRIC_DEFINITIONS: { term: string; text: string }[] = [
  {
    term: "צפיות (סה״כ)",
    text: "כל אירוע listing_view בטווח שנבחר.",
  },
  {
    term: "סשנים ייחודיים",
    text: "מספר מפתחות סשן שונים שצפו במודעה (לפחות פעם אחת).",
  },
  { term: "הפעלות סרטון", text: "כל הפעלה של סרטון במודעה או בפיד הסרטונים." },
  {
    term: "השלמות וידאו",
    text: "סיום הסרטון או צפייה ב-90% לפחות מהמשך.",
  },
  {
    term: "לחיצות «יצירת קשר»",
    text: "מבקר פתח את טופס הפנייה. לחיצה אינה ליד — ייתכן שהטופס לא נשלח.",
  },
  {
    term: "שליחות טופס",
    text: "אירוע lead_submit לאחר שליחה מוצלחת של טופס הפנייה.",
  },
  {
    term: "לידים",
    text: "טופס פנייה שנשלח בפועל ונרשם אצלכם בלידים (ללא כפילויות לאותו טלפון ב-24 שעות).",
  },
];

function deltaLabel(value: number | null): string | undefined {
  if (value == null) return undefined;
  return `${value >= 0 ? "+" : ""}${value}% לעומת התקופה הקודמת`;
}

export function MarketingPerformancePage() {
  useSetPageHeader("ביצועי שיווק", "צפיות, פניות ולידים מהמודעות שלכם");
  const navigate = useNavigate();
  const [days, setDays] = useState<PerformancePeriodDays>(30);
  const { data, loading, error, reload } = useAsyncData(
    () => fetchMyMarketingPerformance(days),
    [days],
  );

  const rows = data?.current ?? [];
  const totals = useMemo(() => sumPerformance(rows), [rows]);
  const prevTotals = useMemo(
    () => sumPerformance(data?.previous ?? []),
    [data?.previous],
  );
  const rate = leadRatePer100Views(totals);
  const recommendations = useMemo(() => buildMarketingRecommendations(totals), [totals]);
  const hasActivity =
    totals.views +
      totals.uniqueSessions +
      totals.videoStarts +
      totals.contactClicks +
      totals.leads >
    0;
  const agencyBrokers = data?.agencyBrokers ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-meta text-sm">
          נתונים שנמדדו בפועל במודעות שלכם. ללא הערכות או נתונים משוערים.
        </p>
        <div
          role="group"
          aria-label="תקופה"
          className="inline-flex rounded-xl border border-border bg-muted/40 p-1"
        >
          {PERFORMANCE_PERIODS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
              className={cn(
                "min-h-10 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                days === d
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {d} ימים
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <PageLoader />
      ) : error ? (
        <EmptyState
          icon={BarChart3}
          title="לא ניתן לטעון את נתוני הביצועים"
          description="נסו לרענן. אם הבעיה נמשכת, פנו לתמיכה."
          actionLabel="ניסיון חוזר"
          onAction={() => void reload()}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="אין עדיין מודעות לשיווק"
          description="לאחר פרסום מודעה, הצפיות והפניות אליה יופיעו כאן."
          actionLabel="למודעות לשיווק"
          onAction={() => navigate("/broker/marketing-listings")}
        />
      ) : (
        <>
          <KpiSection>
            <StatCard
              label="סשנים ייחודיים"
              value={totals.uniqueSessions}
              icon={Eye}
              color="#3b82f6"
              loading={loading}
              subtitle={deltaLabel(
                periodDelta(totals.uniqueSessions, prevTotals.uniqueSessions),
              )}
            />
            <StatCard
              label="הפעלות סרטון"
              value={totals.videoStarts}
              icon={PlayCircle}
              color="#8b5cf6"
              loading={loading}
              subtitle={deltaLabel(periodDelta(totals.videoStarts, prevTotals.videoStarts))}
            />
            <StatCard
              label="השלמות וידאו"
              value={totals.videoCompletes}
              icon={TrendingUp}
              color="#6366f1"
              loading={loading}
            />
            <StatCard
              label="לחיצות «יצירת קשר»"
              value={totals.contactClicks}
              icon={MousePointerClick}
              color="#f59e0b"
              loading={loading}
            />
            <StatCard
              label="לידים מהמודעות"
              value={totals.leads}
              subtitle={
                rate == null ? undefined : `${rate} לידים לכל 100 סשנים ייחודיים`
              }
              icon={Target}
              color="#10b981"
              to="/broker/leads"
              loading={loading}
            />
          </KpiSection>

          {!hasActivity ? (
            <p
              className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground"
              role="status"
            >
              לא נרשמה פעילות במודעות שלכם ב-{days} הימים האחרונים.
            </p>
          ) : null}

          {recommendations.length > 0 ? (
            <Card>
              <CardContent className="space-y-3 pt-6">
                <h3 className="font-semibold">המלצות מבוססות נתונים</h3>
                <ul className="space-y-3">
                  {recommendations.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-xl border border-border/80 bg-muted/20 p-3 text-sm"
                    >
                      <p className="font-medium">{r.title}</p>
                      <p className="mt-1 text-muted-foreground">{r.detail}</p>
                      <p className="mt-2 text-meta text-xs">מקור: {r.source}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {agencyBrokers.length > 1 ? (
            <Card>
              <CardContent className="pt-6">
                <h3 className="mb-3 font-semibold">ביצועי צוות המשרד (מודעות מפורסמות)</h3>
                <ul className="divide-y divide-border/60" aria-label="ביצועים לפי מתווך במשרד">
                  {agencyBrokers.map((b) => (
                    <li
                      key={b.brokerUserId}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                    >
                      <span className="font-medium">{b.displayName}</span>
                      <span className="text-meta text-xs tabular-nums">
                        {b.uniqueSessions} סשנים · {b.videoStarts} סרטון · {b.contactClicks} לחיצות ·{" "}
                        {b.leads} לידים
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardContent className="pt-6">
              <h3 className="mb-3 font-semibold">לפי מודעה</h3>
              <ul
                className="divide-y divide-border/60"
                aria-label="ביצועים לפי מודעה"
              >
                {rows.map((r) => (
                  <li
                    key={r.listingId}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      {r.lifecycleStatus === "published" ? (
                        <Link
                          to={`/market/listing/${r.listingId}`}
                          className="line-clamp-2 font-medium hover:text-primary hover:underline"
                        >
                          {r.title}
                        </Link>
                      ) : (
                        <p className="line-clamp-2 font-medium">{r.title}</p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            r.lifecycleStatus === "published"
                              ? "success"
                              : "outline"
                          }
                        >
                          {STATUS_LABELS[r.lifecycleStatus] ??
                            r.lifecycleStatus}
                        </Badge>
                        <span className="text-meta text-xs">
                          {r.listingType === "rent" ? "השכרה" : "מכירה"}
                        </span>
                      </div>
                    </div>
                    <dl className="grid shrink-0 grid-cols-5 gap-2 text-center text-xs sm:w-[22rem]">
                      {[
                        ["סשנים", r.uniqueSessions],
                        ["סרטון", r.videoStarts],
                        ["השלמה", r.videoCompletes],
                        ["לחיצות", r.contactClicks],
                        ["לידים", r.leads],
                      ].map(([label, value]) => (
                        <div key={label as string}>
                          <dt className="text-meta">{label}</dt>
                          <dd className="text-base font-semibold tabular-nums">
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <h3 className="mb-3 font-semibold">איך נמדד</h3>
              <dl className="space-y-2 text-sm">
                {METRIC_DEFINITIONS.map((d) => (
                  <div key={d.term}>
                    <dt className="inline font-medium">{d.term}: </dt>
                    <dd className="inline text-muted-foreground">{d.text}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}