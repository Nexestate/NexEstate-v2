import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PageHero } from '../../components/market/PageHero';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { MoneyInput } from '../../components/ui/MoneyInput';
import { setPublicPageMeta } from '../../lib/publicPageMeta';
import { computeYieldResults } from '../../lib/calculatorYield';
import { formatCurrency } from '../../lib/utils';

export function CalculatorPage() {
  const [searchParams] = useSearchParams();
  const priceFromQuery = searchParams.get('price');
  const [price, setPrice] = useState(priceFromQuery && Number(priceFromQuery) > 0 ? priceFromQuery : '2000000');
  const [rent, setRent] = useState('8000');
  const [expenses, setExpenses] = useState('1500');
  const [downPayment, setDownPayment] = useState('500000');
  const [vacancyPct, setVacancyPct] = useState('5');
  const [acquisitionCosts, setAcquisitionCosts] = useState('80000');

  useEffect(() => {
    return setPublicPageMeta({
      title: 'מחשבון תשואה לנדל״ן | NexEstate',
      description:
        'חישוב תשואה ברוטו ונטו, Cash-on-Cash ותקופת החזר — עם הנחות פנויות והוצאות רכישה. כלי הערכה בלבד, ללא הבטחת תשואה.',
      canonicalPath: '/calculator',
    });
  }, []);

  const results = useMemo(
    () =>
      computeYieldResults({
        price: Number(price) || 0,
        rent: Number(rent) || 0,
        expenses: Number(expenses) || 0,
        downPayment: Number(downPayment) || 0,
        vacancyPct: Number(vacancyPct) || 0,
        acquisitionCosts: Number(acquisitionCosts) || 0,
      }),
    [price, rent, expenses, downPayment, vacancyPct, acquisitionCosts],
  );

  return (
    <PublicLayout>
      <PageHero
        title="מחשבון תשואה"
        subtitle="הערכת תשואה ברוטו ונטו — כלי חינמי להשוואה, לא ייעוץ השקעות"
      />

      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">פרטי הנכס והנחות</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MoneyInput label="מחיר רכישה" value={price} onChange={setPrice} />
            <MoneyInput label="שכירות חודשית (ברוטו)" value={rent} onChange={setRent} />
            <MoneyInput label="הוצאות תפעול חודשיות" value={expenses} onChange={setExpenses} />
            <label className="block text-sm">
              <span className="mb-1 block text-muted-foreground">אחוז פנויות שנתי (הנחה)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={vacancyPct}
                onChange={(e) => setVacancyPct(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </label>
            <MoneyInput label="הון עצמי (מקדמה)" value={downPayment} onChange={setDownPayment} />
            <MoneyInput label="עלויות רכישה (עו״ד, מס, שיפוץ)" value={acquisitionCosts} onChange={setAcquisitionCosts} />
          </CardContent>
        </Card>

        <Card className="border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle className="text-base">תוצאות (הערכה)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              { label: 'שכירות אפקטיבית (חודש)', value: formatCurrency(results.effectiveRent) },
              { label: 'הכנסה שנתית נטו', value: formatCurrency(results.annualNet) },
              { label: 'תשואה ברוטו על מחיר נכס', value: `${results.grossYield.toFixed(2)}%` },
              { label: 'תשואה נטו על מחיר נכס', value: `${results.netYield.toFixed(2)}%`, highlight: true },
              { label: 'Cash-on-Cash (הון + עלויות רכישה)', value: `${results.cashOnCash.toFixed(2)}%` },
              { label: 'תקופת החזר משוערת', value: annualNetPositive(results) ? `${results.paybackYears.toFixed(1)} שנים` : '—' },
            ].map(({ label, value, highlight }) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-xl border border-border bg-card/50 px-4 py-3"
              >
                <span className="text-sm text-muted-foreground">{label}</span>
                <span className={`text-lg font-bold ${highlight ? 'text-success' : ''}`}>{value}</span>
              </div>
            ))}
            <p className="text-xs leading-relaxed text-muted-foreground">
              הנוסחאות: ברוטו = (שכירות×12)÷מחיר; נטו = ((שכירות×(1−פנויות)−הוצאות)×12)÷מחיר; Cash-on-Cash =
              נטו שנתי÷(הון עצמי+עלויות רכישה). אין מיסוי, מימון או אינפלציה. התוצאות אינן מבטיחות תשואה עתידית.
            </p>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}

function annualNetPositive(results: { annualNet: number }): boolean {
  return results.annualNet > 0;
}