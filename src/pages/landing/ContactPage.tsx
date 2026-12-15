import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PublicInquiryForm } from '../../components/landing/PublicInquiryForm';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PageHero } from '../../components/market/PageHero';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import type { PublicInquiryType } from '../../lib/services/publicSiteInquiryService';
import { setPublicPageMeta } from '../../lib/publicPageMeta';

const TYPES: PublicInquiryType[] = [
  'general',
  'demo',
  'broker',
  'agency',
  'property_management',
  'partnership',
];

const TYPE_HE: Record<PublicInquiryType, string> = {
  general: 'פנייה כללית',
  demo: 'בקשת הדגמה',
  broker: 'מתווך',
  agency: 'משרד תיווך',
  property_management: 'ניהול נכסים',
  partnership: 'שותפות',
};

export function ContactPage() {
  const [params, setParams] = useSearchParams();
  const typeParam = params.get('type');
  const intent = params.get('intent');
  const inquiryType = (TYPES.includes(typeParam as PublicInquiryType) ? typeParam : 'general') as PublicInquiryType;
  const sourcePath = useMemo(() => {
    const from = params.get('from');
    return from ? `/contact?type=${inquiryType}&from=${from}` : `/contact?type=${inquiryType}`;
  }, [params, inquiryType]);

  useEffect(
    () =>
      setPublicPageMeta({
        title: 'צור קשר | NexEstate',
        description: 'פנייה לצוות NexEstate, בקשת הדגמה או מידע על המוצר — ללא הרשמה.',
        canonicalPath: '/contact',
      }),
    [],
  );

  return (
    <PublicLayout>
      <PageHero
        title="צור קשר"
        subtitle="מידע, הדגמה או שאלה על המוצר — הפנייה מגיעה לצוות NexEstate בלבד"
      />
      {intent === 'visitor-help' ? (
        <div className="mx-auto max-w-3xl px-4 pb-4 text-sm text-muted-foreground">
          למבקרים: השתמשו בעוזר הצף בתחתית המסך לשאלות כלליות על האתר. לפנייה אנושית מלאו את הטופס למטה.
        </div>
      ) : null}
      {intent === 'support' ? (
        <div className="mx-auto max-w-3xl px-4 pb-4 text-sm text-muted-foreground">
          תמיכה טכנית ללקוחות מחוברים מתבצעת בהגדרות החשבון (פרטיות ותמיכה) לאחר התחברות — לא בטופס ציבורי זה.
        </div>
      ) : null}
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">סוג פנייה</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set('type', t);
                  setParams(next);
                }}
                className={`rounded-xl px-3 py-2 text-start text-sm ${
                  t === inquiryType ? 'bg-primary/10 font-semibold text-primary' : 'hover:bg-muted'
                }`}
              >
                {TYPE_HE[t]}
              </button>
            ))}
            <Link to="/register" className="mt-4 text-xs text-primary underline">
              מעדיפים להירשם ישירות?
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{TYPE_HE[inquiryType]}</CardTitle>
          </CardHeader>
          <CardContent>
            <PublicInquiryForm inquiryType={inquiryType} sourcePath={sourcePath} />
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  );
}