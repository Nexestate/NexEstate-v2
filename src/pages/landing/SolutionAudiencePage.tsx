import { useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ProductScreenshot } from '../../components/landing/ProductScreenshot';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { PageHero } from '../../components/market/PageHero';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { solutionBySlug, SOLUTION_AUDIENCES } from '../../data/solutionAudiences';
import { setPublicPageMeta } from '../../lib/publicPageMeta';

export function SolutionAudiencePage() {
  const { audience } = useParams<{ audience: string }>();
  const page = audience ? solutionBySlug(audience) : undefined;

  useEffect(() => {
    if (!page) return;
    return setPublicPageMeta({
      title: page.metaTitle,
      description: page.metaDescription,
      canonicalPath: `/solutions/${page.slug}`,
    });
  }, [page]);

  if (!page) return <Navigate to="/solutions" replace />;

  const Icon = page.icon;

  return (
    <PublicLayout>
      <nav aria-label="breadcrumb" className="mx-auto max-w-6xl px-4 pt-6 text-sm text-muted-foreground">
        <Link to="/" className="hover:text-primary">
          דף הבית
        </Link>
        <span className="mx-2">/</span>
        <Link to="/solutions" className="hover:text-primary">
          פתרונות
        </Link>
        <span className="mx-2">/</span>
        <span className="text-foreground">{page.audienceLabel}</span>
      </nav>

      <PageHero title={page.title} subtitle={page.heroSubtitle} />

      <div className="mx-auto max-w-6xl space-y-12 px-4 py-10">
        <div className="flex items-center gap-3 text-primary">
          <Icon className="h-8 w-8" aria-hidden />
          <span className="text-sm font-medium text-muted-foreground">{page.audienceLabel}</span>
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">אתגרים</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="list-inside list-disc space-y-2 text-sm text-muted-foreground">
                {page.pains.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">תהליכי עבודה לדוגמה</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="list-inside list-decimal space-y-2 text-sm">
                {page.workflows.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        <section>
          <h2 className="mb-4 text-lg font-bold">יכולות במוצר</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {page.capabilities.map((c) => (
              <li key={c} className="rounded-xl border border-border px-4 py-3 text-sm">
                {c}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-4 text-lg font-bold">צילומי מסך מהמערכת</h2>
          <p className="mb-6 text-sm text-muted-foreground">
            תמונות אמיתיות מממשק NexEstate עם נתוני הדגמה מסביבת פיתוח מקומית — לא נתוני לקוחות בפרודקשן.
          </p>
          <div className="grid gap-8 md:grid-cols-2">
            {page.screenshots.map((s) => (
              <ProductScreenshot key={s.src} src={s.src} alt={s.alt} caption={s.caption} />
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-4 text-lg font-bold">יתרונות</h2>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {page.benefits.map((b) => (
              <li key={b} className="rounded-lg border border-border/60 px-3 py-2">
                {b}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="mb-4 text-lg font-bold">שאלות נפוצות</h2>
          <div className="space-y-3">
            {page.faqs.map((f) => (
              <details key={f.q} className="rounded-xl border border-border px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium">{f.q}</summary>
                <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>

      <section className="border-t border-border bg-muted/30 px-4 py-12">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
          <h2 className="text-xl font-bold">{page.ctaLabel}</h2>
          <p className="text-sm text-muted-foreground">
            אין מחיר מנוי מפורסם עד לאישור בעלים. פרטי קשר מאומתים — רישום החלטות בעלים.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to={`/contact?type=${contactTypeForSlug(page.slug)}`}>
              <Button className="rounded-full">שאלה או הדגמה</Button>
            </Link>
            <Link to="/register">
              <Button variant="outline" className="rounded-full">
                {page.ctaLabel}
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="ghost" className="rounded-full">
                כניסה
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

function contactTypeForSlug(slug: string) {
  if (slug === 'brokers') return 'broker';
  if (slug === 'agencies') return 'agency';
  if (slug === 'owners' || slug === 'managers') return 'property_management';
  if (slug === 'buyers') return 'general';
  return 'demo';
}

export function SolutionsHubPage() {
  useEffect(
    () =>
      setPublicPageMeta({
        title: 'פתרונות לפי תפקיד | NexEstate',
        description:
          'דפי פתרון למתווכים, משרדים, בעלי נכסים, מנהלים וקונים — יכולות אמיתיות במוצר.',
        canonicalPath: '/solutions',
      }),
    [],
  );

  return (
    <PublicLayout>
      <PageHero
        title="פתרונות לפי תפקיד"
        subtitle="תוכן ייעודי, צילומי מסך אמיתיים מהמוצר (הדגמה מקומית), בלי מספרים מסחריים מומצאים"
      />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-12 sm:grid-cols-2">
        {SOLUTION_AUDIENCES.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.slug}
              to={`/solutions/${s.slug}`}
              className="group rounded-2xl border border-border bg-card p-6 transition hover:border-primary/40 hover:bg-primary/5"
            >
              <Icon className="mb-3 h-8 w-8 text-primary" aria-hidden />
              <h2 className="text-lg font-semibold group-hover:text-primary">{s.audienceLabel}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{s.metaDescription}</p>
            </Link>
          );
        })}
      </div>
    </PublicLayout>
  );
}