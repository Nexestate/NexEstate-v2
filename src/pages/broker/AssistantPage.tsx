import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrokerWorkspaceShell } from '../../components/broker/BrokerWorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { useAuth } from '../../contexts/AuthContext';
import { useSetPageHeader } from '../../contexts/PageHeaderContext';
import { answerAuthorizedQuestion, type AssistantFacts } from '../../lib/assistant/authorizedAssistant';
import { leasesEndingInFuture, leasesRequiringAttention } from '../../lib/brokerMetrics';
import { overduePayments, sumPaymentAmounts } from '../../lib/brokerDashboardInsights';
import { projectLeaseIncomeForecast } from '../../lib/reports/leaseIncomeForecast';
import { buildPortfolioRentInsights } from '../../lib/reports/rentChangeReport';
import { fetchLeases, fetchPayments, fetchProperties, fetchTasks } from '../../lib/services';
import { fetchServiceRequestsForProperty } from '../../lib/services/serviceRequestsService';
import { isDemoMode } from '../../lib/services/serviceHelpers';

export function AssistantPage() {
  useSetPageHeader('עוזר תפעולי', 'תשובות מנתונים שהחשבון מורשה לראות — בלי ספק AI חיצוני');
  const { user } = useAuth();
  const [facts, setFacts] = useState<AssistantFacts | null>(null);
  const [question, setQuestion] = useState('כמה חוזים פעילים?');
  const [answer, setAnswer] = useState<string | null>(null);
  const [href, setHref] = useState<string | null>(null);
  const [hrefLabel, setHrefLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    void (async () => {
      try {
        const [leases, payments, tasks, properties] = await Promise.all([
          fetchLeases(user.id),
          fetchPayments(),
          fetchTasks(user.id),
          fetchProperties(user.id),
        ]);
        const overdue = overduePayments(payments);
        const units = properties.flatMap((property) => property.units);
        const rent = buildPortfolioRentInsights(leases, units);
        const ending = leasesEndingInFuture(leases, 90);
        const requestBags = await Promise.all(
          properties.map((property) => fetchServiceRequestsForProperty(property.id).catch(() => ({ orders: [] }))),
        );
        const openMaintenance = requestBags
          .flatMap((bag) => bag.orders)
          .filter((order) => order.status !== 'done').length;
        setFacts({
          activeLeases: leases.filter((l) => l.is_active !== false).length,
          overduePayments: overdue.length,
          overdueAmount: sumPaymentAmounts(overdue),
          openTasks: tasks.filter((t) => t.status !== 'done').length,
          expiringLeases: leasesRequiringAttention(leases).length,
          vacantUnits: units.filter((unit) => unit.unit_status === 'available').length,
          unitsBecomingVacant: new Set(ending.map((lease) => lease.unit_id).filter(Boolean)).size,
          expectedContractIncome6m: projectLeaseIncomeForecast(leases, { monthsAhead: 6 }).reduce(
            (sum, point) => sum + point.projectedIncome,
            0,
          ),
          depositsRecorded: leases.filter((lease) => (lease.deposit ?? 0) > 0).length,
          openMaintenance,
          rentChangePercent: rent.averagePercentChange,
          rentChangePairs: rent.pairCount,
        });
      } catch {
        setError('לא ניתן לטעון את הנתונים המורשים כרגע.');
      }
    })();
  }, [user?.id]);

  return (
    <BrokerWorkspaceShell
      scope="global"
      scopeDescription={
        isDemoMode()
          ? 'מצב הדגמה — התשובות מבוססות על נתוני הדוגמה של הסשן'
          : 'העוזר קורא רק נתונים שכבר נטענו בהרשאות החשבון'
      }
      breadcrumbs={[
        { label: 'לוח בקרה', to: '/broker' },
        { label: 'עוזר תפעולי' },
      ]}
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">שאלה תפעולית</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <textarea
            className="min-h-24 w-full rounded-xl border border-border bg-background p-3 text-sm"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <Button
            type="button"
            disabled={!facts}
            onClick={() => {
              if (!facts) return;
              const result = answerAuthorizedQuestion(question, facts);
              setAnswer(result.answerHe);
              setHref(result.href ?? null);
              setHrefLabel(result.hrefLabel ?? null);
            }}
          >
            הצג תשובה
          </Button>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {answer ? <p className="rounded-xl border border-border bg-muted/20 p-3 text-sm">{answer}</p> : null}
          {href && hrefLabel ? (
            <Link to={href} className="text-sm font-medium text-primary underline">
              {hrefLabel}
            </Link>
          ) : null}
        </CardContent>
      </Card>
    </BrokerWorkspaceShell>
  );
}
