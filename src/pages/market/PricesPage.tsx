import { Link } from 'react-router-dom';
import { useEffect } from 'react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { setPublicPageMeta } from '../../lib/publicPageMeta';
import { PageHero } from '../../components/market/PageHero';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';

export function PricesPage() {
  useEffect(() => {
    return setPublicPageMeta({
      title: 'מחירי שוק — מידע ומקורות | NexEstate',
      description:
        'מחירי שוק ועסקאות: הבחנה בין מחירי שאילתה, עסקאות שנסגרו והערכות. נתוני שוק מאומתים יפורסמו לאחר אישור מקור.',
      canonicalPath: '/prices',
    });
  }, []);

  return (
    <PublicLayout>
      <PageHero
        title="מחירי שוק"
        subtitle="מידע על מקורות נתונים — לא מדד מחירים חי עד לחיבור מקור רשמי מאושר"
      />

      <div className="mx-auto max-w-3xl space-y-8 px-4 py-12">
        <Card className="border-primary/20">
          <CardContent className="space-y-4 p-6 text-sm leading-relaxed text-muted-foreground">
            <p className="text-base font-semibold text-foreground">אין כרגע נתוני שוק חיים באתר</p>
            <p>
              לצורך מסחרי איננו מציגים טבלאות מחירים מלאכותיות כאילו הן מידע שוק אמיתי. עד לאישור בעלים על מקור
              נתונים חוקי ואמין, הדף משמש להסבר בלבד.
            </p>
            <ul className="list-inside list-disc space-y-2">
              <li>
                <strong className="text-foreground">מחיר שאילתה (asking)</strong> — מחיר המודעה; לא עסקה שנסגרה.
              </li>
              <li>
                <strong className="text-foreground">עסקה שנסגרה</strong> — מחיר רישום או דיווח רשמי (עתידי במפת עסקאות).
              </li>
              <li>
                <strong className="text-foreground">הערכה / מדד</strong> — מודל או סטטיסטיקה מוסדרת; ייפרסם רק עם מקור
                מזוהה.
              </li>
            </ul>
            <p>
              מחקר היתכנות:{' '}
              <Link to="/deals" className="text-primary underline">
                מפת עסקאות
              </Link>{' '}
              (תכנון; ללא סריקה לא מורשית).
            </p>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3">
          <Link to="/calculator">
            <Button variant="outline" className="rounded-full">
              מחשבון תשואה (הערכה)
            </Button>
          </Link>
          <Link to="/market">
            <Button className="rounded-full">מודעות בשוק הפתוח</Button>
          </Link>
          <Link to="/contact?type=general">
            <Button variant="ghost" className="rounded-full">
              עדכון כשיהיו נתוני שוק
            </Button>
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}