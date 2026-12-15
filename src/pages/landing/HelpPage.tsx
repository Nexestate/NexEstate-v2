import { HelpCircle, LifeBuoy, MessageCircle, Send } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { openVisitorAssistant } from '../../components/landing/PublicVisitorAssistant';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PageHero } from '../../components/market/PageHero';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { useAuth } from '../../contexts/AuthContext';
import { VISITOR_ASSISTANT_SUGGESTED_TOPICS } from '../../data/publicVisitorAssistantKb';
import { setPublicPageMeta } from '../../lib/publicPageMeta';
import {
  anonymousPersonalSupportLoginPath,
  resolvePublicSupportPath,
} from '../../lib/publicSupportNavigation';

export function HelpPage() {
  const { user } = useAuth();
  const personalSupportHref = user
    ? resolvePublicSupportPath(user)
    : anonymousPersonalSupportLoginPath('broker');

  useEffect(
    () =>
      setPublicPageMeta({
        title: 'מרכז עזרה | NexEstate',
        description:
          'שאלות נפוצות, עוזר דיגיטלי, יצירת קשר ותמיכה אישית למשתמשים רשומים — ללא חובה להתחבר.',
        canonicalPath: '/help',
      }),
    [],
  );

  return (
    <PublicLayout>
      <PageHero
        title="איך אפשר לעזור לכם?"
        subtitle="מרכז עזרה ציבורי — שאלות נפוצות, עוזר דיגיטלי ופנייה לצוות. תמיכה אישית בחשבון זמינה לאחר התחברות."
      />

      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-10 sm:grid-cols-2">
        <Card className="border-primary/25 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageCircle className="h-5 w-5 text-primary" aria-hidden />
              העוזר הדיגיטלי
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>מענה אוטומטי לשאלות נפוצות — לא צ׳אט חי ולא שירות בינה מלאכותית בתשלום.</p>
            <Button type="button" className="w-full rounded-full sm:w-auto" onClick={() => openVisitorAssistant()}>
              פתיחת העוזר הדיגיטלי
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Send className="h-5 w-5 text-primary" aria-hidden />
              יצירת קשר
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>השאירו פנייה או בקשת הדגמה — בלי חשבון. הפנייה מגיעה לצוות NexEstate בלבד.</p>
            <Link to="/contact?from=help">
              <Button variant="outline" className="w-full rounded-full sm:w-auto">
                מעבר לטופס יצירת קשר
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      <section id="faq" className="mx-auto max-w-5xl scroll-mt-24 px-4 pb-10">
        <div className="mb-4 flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-primary" aria-hidden />
          <h2 className="text-xl font-bold">שאלות נפוצות</h2>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {VISITOR_ASSISTANT_SUGGESTED_TOPICS.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="h-full w-full rounded-2xl border border-border/70 bg-card p-4 text-start transition-colors hover:border-primary/40 hover:bg-primary/5"
                onClick={() => openVisitorAssistant({ topicId: item.id })}
              >
                <p className="text-sm font-semibold text-foreground">{item.label}</p>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.answer}</p>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          לחיפוש חופשי ונושאים נוספים —{' '}
          <button type="button" className="font-semibold text-primary underline" onClick={() => openVisitorAssistant()}>
            פתחו את העוזר הדיגיטלי
          </button>
          .
        </p>
      </section>

      <section id="personal-support" className="mx-auto max-w-5xl scroll-mt-24 px-4 pb-16">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <LifeBuoy className="h-5 w-5 text-primary" aria-hidden />
              תמיכה אישית למשתמשים רשומים
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              פניות תמיכה מחשבון מחובר נפתחות בממשק התמיכה של התפקיד שלכם (לא במערכת כרטיסים נפרדת). זו הודעה
              אסינכרונית — לא צ׳אט חי.
            </p>
            {user ? (
              <Link to={personalSupportHref}>
                <Button className="rounded-full">מעבר לתמיכה בחשבון</Button>
              </Link>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Link to={personalSupportHref}>
                  <Button className="rounded-full">התחברות לתמיכה אישית</Button>
                </Link>
                <Link to="/register" className="text-sm font-semibold text-primary underline">
                  אין חשבון? הרשמה
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </PublicLayout>
  );
}
