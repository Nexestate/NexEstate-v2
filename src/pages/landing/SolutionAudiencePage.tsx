import { useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { ProductScreenshot } from '../../components/landing/ProductScreenshot';
import '../../components/landing/publicMarketing.css';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button } from '../../components/ui/Button';
import { SOLUTION_AUDIENCES, solutionBySlug } from '../../data/solutionAudiences';
import { setPublicPageMeta } from '../../lib/publicPageMeta';

function contactTypeForSlug(slug: string) {
  if (slug === 'brokers') return 'broker';
  if (slug === 'agencies') return 'agency';
  if (slug === 'owners' || slug === 'managers') return 'property_management';
  if (slug === 'buyers') return 'general';
  return 'demo';
}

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
  const heroShot = page.screenshots[0];
  const moreShots = page.screenshots.slice(1);
  const contactType = contactTypeForSlug(page.slug);
  const secondaryTo =
    page.slug === 'buyers' ? '/market' : `/contact?type=${contactType}`;

  return (
    <PublicLayout>
      <div className="public-marketing" dir="rtl">
        <section className="pm-hero">
          <div className="pm-container">
            <nav aria-label="breadcrumb" className="pt-4 text-sm text-muted-foreground">
              <Link to="/" className="hover:text-primary">
                דף הבית
              </Link>
              <span className="mx-2 opacity-50">/</span>
              <Link to="/solutions" className="hover:text-primary">
                פתרונות
              </Link>
              <span className="mx-2 opacity-50">/</span>
              <span className="text-foreground">{page.audienceLabel}</span>
            </nav>

            <div className="pm-hero-grid">
              <div>
                <span className="pm-eyebrow">
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {page.audienceLabel}
                </span>
                <h1 className="pm-title mt-4">{page.title}</h1>
                <p className="pm-lead font-medium text-foreground/90">{page.heroSubtitle}</p>
                <p className="pm-lead mt-3">{page.heroBody}</p>
                <div className="pm-cta-row">
                  <Link to="/register">
                    <Button className="h-11 rounded-full px-6 shadow-lg shadow-primary/25">{page.ctaLabel}</Button>
                  </Link>
                  <Link to={secondaryTo}>
                    <Button variant="outline" className="h-11 rounded-full px-6">
                      {page.secondaryCtaLabel}
                    </Button>
                  </Link>
                </div>
                <ul className="mt-6 space-y-2">
                  {page.pains.slice(0, 3).map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span>פותרים: {p}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {heroShot ? (
                <div>
                  <div className="pm-shot-hero">
                    <img src={heroShot.src} alt={heroShot.alt} loading="eager" decoding="async" />
                  </div>
                  <p className="mt-3 text-center text-xs text-muted-foreground">{heroShot.caption}</p>
                  <div className="text-center">
                    <span className="pm-demo-badge">הדגמה מקומית · לא נתוני לקוחות</span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <section className="pm-section">
          <div className="pm-container">
            <h2 className="pm-section-title">יכולות שעוזרות בעבודה האמיתית</h2>
            <p className="pm-section-sub">
              הסברים בשפה פשוטה על כלים שקיימים במוצר — בלי מונחי מסד נתונים ובלי הבטחות מסחריות.
            </p>
            <div className="pm-card-grid cols-3">
              {page.capabilities.map((c) => {
                const CapIcon = c.icon;
                return (
                  <article key={c.title} className="pm-benefit-card">
                    <div className="pm-icon-badge">
                      <CapIcon className="h-5 w-5" aria-hidden />
                    </div>
                    <h3>{c.title}</h3>
                    <p>{c.body}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="pm-section pm-band">
          <div className="pm-container">
            <h2 className="pm-section-title">{page.valueSectionTitle}</h2>
            <p className="pm-section-sub">{page.valueSectionBody}</p>
            <div className="pm-demo-grid">
              <div>
                {moreShots[0] ? (
                  <ProductScreenshot
                    src={moreShots[0].src}
                    alt={moreShots[0].alt}
                    caption={moreShots[0].caption}
                  />
                ) : heroShot ? (
                  <ProductScreenshot src={heroShot.src} alt={heroShot.alt} caption={heroShot.caption} />
                ) : null}
              </div>
              <div className="space-y-4">
                {page.benefits.map((b) => {
                  const BIcon = b.icon;
                  return (
                    <article key={b.title} className="pm-benefit-card">
                      <div className="flex items-start gap-3">
                        <div className="pm-icon-badge mb-0 shrink-0">
                          <BIcon className="h-5 w-5" aria-hidden />
                        </div>
                        <div>
                          <h3>{b.title}</h3>
                          <p>{b.body}</p>
                        </div>
                      </div>
                    </article>
                  );
                })}
                {moreShots[1] ? (
                  <ProductScreenshot
                    src={moreShots[1].src}
                    alt={moreShots[1].alt}
                    caption={moreShots[1].caption}
                    className="mt-2"
                  />
                ) : null}
              </div>
            </div>
          </div>
        </section>

        <section className="pm-section">
          <div className="pm-container">
            <h2 className="pm-section-title">איך זה עובד בפועל</h2>
            <p className="pm-section-sub">ארבעה שלבים ריאליסטיים לקהל הזה — לפי זרימות שקיימות במוצר.</p>
            <div className="pm-steps">
              {page.workflows.map((step, i) => (
                <article key={step.title} className="pm-step">
                  <span className="pm-step-num">{i + 1}</span>
                  <h3 className="text-base font-bold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="pm-section pm-band">
          <div className="pm-container">
            <h2 className="pm-section-title">שאלות נפוצות</h2>
            <div className="pm-faq mx-auto mt-6 max-w-3xl">
              {page.faqs.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="pm-section">
          <div className="pm-container">
            <div className="pm-final-cta">
              <h2 className="pm-section-title">{page.ctaLabel}</h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">
                אין מחירון מנוי באתר בשלב זה. אפשר להירשם, לבקש הדגמה או לשלוח שאלה דרך הטופס באתר.
              </p>
              <div className="pm-cta-row justify-center">
                <Link to="/register">
                  <Button className="h-11 rounded-full px-6">{page.ctaLabel}</Button>
                </Link>
                <Link to={`/contact?type=${contactType}`}>
                  <Button variant="outline" className="h-11 rounded-full px-6">
                    שאלה או הדגמה
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="ghost" className="h-11 rounded-full px-6">
                    כניסה לחשבון
                  </Button>
                </Link>
              </div>
            </div>
            <div className="mt-8 flex justify-center">
              <Link
                to="/solutions"
                className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                חזרה לכל הפתרונות
              </Link>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}

export function SolutionsHubPage() {
  useEffect(
    () =>
      setPublicPageMeta({
        title: 'פתרונות לפי תפקיד | NexEstate',
        description:
          'דפי פתרון למתווכים, משרדים, בעלי נכסים, מנהלים ורוכשים — יכולות אמיתיות במוצר.',
        canonicalPath: '/solutions',
      }),
    [],
  );

  return (
    <PublicLayout>
      <div className="public-marketing" dir="rtl">
        <section className="pm-hero">
          <div className="pm-container pm-hero-grid" style={{ gridTemplateColumns: '1fr' }}>
            <div className="mx-auto max-w-3xl text-center">
              <span className="pm-eyebrow">פתרונות מקצועיים</span>
              <h1 className="pm-title mt-4">בחרו את הקהל שלכם</h1>
              <p className="pm-lead mx-auto">
                כל דף מציג יכולות קיימות במוצר, צילומי מסך מהדגמה מקומית ומסלול ברור להרשמה או לשאלה — בלי מספרים
                מסחריים מומצאים.
              </p>
            </div>
          </div>
        </section>
        <section className="pm-section">
          <div className="pm-container">
            <div className="pm-hub-grid">
              {SOLUTION_AUDIENCES.map((s) => {
                const SIcon = s.icon;
                return (
                  <Link key={s.slug} to={`/solutions/${s.slug}`} className="pm-hub-card group">
                    <div className="pm-icon-badge">
                      <SIcon className="h-5 w-5" aria-hidden />
                    </div>
                    <h2 className="text-lg font-bold group-hover:text-primary">{s.audienceLabel}</h2>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{s.heroSubtitle}</p>
                    <span className="mt-4 text-sm font-semibold text-primary">לדף הפתרון ←</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
