import {
  BarChart3,
  Building,
  Building2,
  ChevronDown,
  Factory,
  Home,
  Search,
  Sparkles,
  Store,
  TreePine,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../ui/Button';
import { ForwardLinkText } from '../ui/ForwardLinkText';
import { PUBLIC_FOOTER_SECTIONS } from '../../config/publicNav';
import { useAuth } from '../../contexts/AuthContext';
import { resolvePublicSupportPath } from '../../lib/publicSupportNavigation';
import { cn } from '../../lib/utils';
import { AnimatedSearchInput } from './AnimatedSearchInput';
import { ProductScreenshot } from './ProductScreenshot';

/* ─── Data ─── */

const HIGHLIGHTS = [
  { value: 'ניהול נכסים', label: 'יחידות, שוכרים וחוזים' },
  { value: 'חיפוש נכסים', label: 'מכירה, השכרה ומסחרי' },
  { value: 'שיווק נכסים', label: 'מודעות ודף מתווך ציבורי' },
  { value: 'שיתוף נכסים', label: 'הרשאות צפייה ועריכה' },
];

const QUICK_LINKS = [
  { label: 'דירה בתל אביב', href: '/market?q=דירה בתל אביב' },
  { label: 'משרדים להשכרה', href: '/market?q=משרדים להשכרה' },
  { label: 'מחסנים', href: '/market?category=מחסנים' },
  { label: 'מגרש בראשון לציון', href: '/market?q=מגרש בראשון לציון' },
];

const CATEGORIES = [
  { icon: Building, label: 'דירות', color: '#3b82f6' },
  { icon: Home, label: 'בתים', color: '#22c55e' },
  { icon: Building2, label: 'משרדים', color: '#8b5cf6' },
  { icon: Store, label: 'מסחרי', color: '#f59e0b' },
  { icon: Factory, label: 'תעשייה', color: '#ef4444' },
  { icon: TreePine, label: 'מגרשים', color: '#10b981' },
];

const SERVICE_TABS = [
  {
    id: 'publish',
    label: 'פרסום נכס',
    icon: Building2,
    features: [
      { icon: Sparkles, title: 'פרסום מהיר', desc: 'העלה נכס ב-5 דקות עם תמונות ופרטים מלאים' },
      { icon: TrendingUp, title: 'חשיפה בשוק הפתוח', desc: 'מודעות שפורסמו במפורש מוצגות בשוק הציבורי' },
      { icon: BarChart3, title: 'סטטיסטיקות בזמן אמת', desc: 'מעקב צפיות, פניות ומועדפים' },
      { icon: Users, title: 'גישה למתווכים', desc: 'פרטי מפרסם וקישור לדף מתווך ציבורי כשהוא זמין' },
    ],
    screenshot: {
      src: '/landing/solutions/brokers-dashboard.png',
      alt: 'לוח בקרה למתווך',
      caption: 'לוח בקרה (הדגמה מקומית)',
    },
  },
  {
    id: 'crm',
    label: 'ניהול לקוחות',
    icon: Users,
    features: [
      { icon: TrendingUp, title: 'ניהול לידים', desc: 'מעקב מלא מליד ועד סגירה — טבלה וקנבן' },
      { icon: Users, title: 'CRM מתקדם', desc: 'לקוחות, משימות והתראות במקום אחד' },
      { icon: BarChart3, title: 'דוחות וניתוח', desc: 'סטטיסטיקות ביצועים ותחזיות' },
    ],
    screenshot: {
      src: '/landing/solutions/brokers-leads.png',
      alt: 'מסך לידים',
      caption: 'ניהול לידים (הדגמה מקומית)',
    },
  },
] as const;

export const FAQ = [
  {
    q: 'איך מפרסמים נכס?',
    a: 'נרשמים כמתווך (או מוכר פרטי), מוסיפים נכס מהדשבורד עם תמונות ופרטים, ובוחרים אילו פרטים לפרסם בשוק הציבורי.',
  },
  {
    q: 'איך משתפים נכס עם שותף?',
    a: 'ממסך השיתוף — שולחים הזמנה במייל עם רמת הרשאה (צפייה/עריכה/מנהל). לאחר אימות כתובת המייל, הנכס מופיע בהתאם להרשאה שניתנה.',
  },
  {
    q: 'מה כולל CRM המערכת?',
    a: 'ניהול לידים (טבלה + קנבן), לקוחות, משימות, התראות על חוזים ותשלומים, ודוחות פיננסיים — הכל במקום אחד.',
  },
  {
    q: 'האם יש ניהול שוכרים וחוזים?',
    a: 'כן — ניהול יחידות, שוכרים, חוזי שכירות, מעקב תשלומים והתראות על חוזים שעומדים להסתיים.',
  },
];

export function HeroSection() {
  const navigate = useNavigate();
  const [english, setEnglish] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    navigate(`/market${params.toString() ? `?${params}` : ''}`);
  };

  return (
    <section id="hero" className="relative overflow-hidden px-4 pb-20 pt-12 sm:pt-20">
      <div className="pointer-events-none absolute inset-0 hero-gradient" />
      <div className="pointer-events-none absolute start-1/4 top-16 h-72 w-72 rounded-full bg-primary/15 blur-3xl animate-orb-drift" />
      <div className="pointer-events-none absolute end-1/4 top-32 h-56 w-56 rounded-full bg-accent/12 blur-3xl animate-orb-drift" style={{ animationDelay: '2s' }} />
      <div className="pointer-events-none absolute start-1/2 top-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/5 blur-3xl animate-pulse-glow" />

      <div className="relative mx-auto max-w-4xl text-center">
        <div lang={english ? 'en' : 'he'} dir={english ? 'ltr' : 'rtl'}>
          <h1 className="animate-fade-up text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl lg:text-[4.5rem]">
            <span className="text-foreground">{english ? 'All of real estate. ' : 'כל עולם הנדל״ן. '}</span>
            <span className="text-primary">{english ? 'All in one place.' : 'במקום אחד.'}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg animate-fade-up" style={{ animationDelay: '0.1s' }}>
            {english
              ? 'A real estate platform connecting property seekers, owners and professionals — with smart tools for search, marketing and property management.'
              : 'פלטפורמת נדל״ן המחברת בין מחפשי נכסים, בעלי נכסים ואנשי מקצוע - עם כלים חכמים לחיפוש, שיווק וניהול נדל״ן.'}
          </p>
          <button type="button" lang={english ? 'he' : 'en'} onClick={() => setEnglish(!english)}
            className="mt-2 px-3 py-2 text-sm text-primary underline underline-offset-4">
            {english ? 'תקציר בעברית' : 'English overview'}
          </button>
        </div>

        <div className="mx-auto mt-10 max-w-3xl animate-fade-up pt-3" style={{ animationDelay: '0.2s' }}>
          <div className="hero-search-bar relative flex items-center gap-2 rounded-full border border-primary/30 p-1.5 pe-2 backdrop-blur-xl sm:p-2 sm:pe-2.5">
            <span className="hero-smart-badge absolute -top-3 start-5 z-10 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold sm:start-6">
              <Sparkles className="h-3 w-3" />
              חיפוש חכם
            </span>
            <AnimatedSearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              onSubmit={handleSearch}
            />
            <Button
              className="hero-search-btn h-11 shrink-0 rounded-full px-7 text-sm font-bold sm:h-12 sm:px-9"
              onClick={handleSearch}
            >
              <Search className="h-4 w-4 shrink-0" />
              חיפוש
            </Button>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {QUICK_LINKS.map((link) => (
              <Link
                key={link.label}
                to={link.href}
                className="hero-quick-link rounded-full px-3.5 py-1.5 text-xs font-medium text-primary/90 transition-colors sm:text-sm"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 animate-fade-up" style={{ animationDelay: '0.3s' }}>
          {HIGHLIGHTS.map((item) => (
            <div key={item.value} className="stat-card-glow rounded-2xl px-4 py-5 sm:px-5 sm:py-6">
              <div className="text-base font-bold text-primary sm:text-lg">{item.value}</div>
              <div className="mt-1.5 text-xs text-muted-foreground">{item.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CategoriesSection() {
  const [active, setActive] = useState<string | null>(null);

  return (
    <section id="categories" className="px-4 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">סוגי נכסים</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">בחר קטגוריה והתחל לחפש</p>
          </div>
          <Link to="/market" className="hidden text-sm text-primary transition-colors hover:underline sm:block">
            <ForwardLinkText>לכל הנכסים</ForwardLinkText>
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
          {CATEGORIES.map(({ icon: Icon, label, color }) => (
            <Link
              key={label}
              to={`/market?category=${encodeURIComponent(label)}`}
              className={cn(
                'category-glow group flex min-h-[140px] flex-col items-center justify-end gap-4 rounded-2xl border border-border/60 p-5 sm:min-h-[160px]',
                active === label && 'border-primary/40',
              )}
              style={{ '--glow-color': `${color}55` } as React.CSSProperties}
              onMouseEnter={() => setActive(label)}
              onMouseLeave={() => setActive(null)}
            >
              <span
                className="grid h-14 w-14 place-items-center rounded-2xl transition-all duration-300 group-hover:scale-110 sm:h-16 sm:w-16"
                style={{
                  backgroundColor: `${color}18`,
                  color,
                  boxShadow: active === label ? `0 0 32px ${color}50` : `0 0 16px ${color}20`,
                }}
              >
                <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
              </span>
              <span className="text-sm font-semibold">{label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FeaturesSection() {
  const [service, setService] = useState<string>('publish');
  const tab = SERVICE_TABS.find((t) => t.id === service)!;

  return (
    <section id="features" className="px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">כלים שקיימים במוצר היום</h2>
          <p className="mt-2 text-muted-foreground">צילומי מסך אמיתיים מהמערכת — נתוני הדגמה מקומיים, לא תוצאות לקוח</p>
        </div>

        <div className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {SERVICE_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setService(id)}
              className={cn(
                'service-card flex flex-col items-center gap-3 rounded-2xl border border-border/60 p-5 transition-all sm:p-6',
                service === id && 'service-card-active',
              )}
            >
              <span
                className={cn(
                  'grid h-12 w-12 place-items-center rounded-xl transition-colors',
                  service === id ? 'bg-warning/20 text-warning' : 'bg-primary/10 text-primary',
                )}
              >
                <Icon className="h-6 w-6" />
              </span>
              <span className="text-center text-sm font-semibold">{label}</span>
            </button>
          ))}
        </div>

        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="space-y-4">
            {tab.features.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex gap-4 rounded-2xl border border-border/50 bg-card/40 p-4 transition-all hover:border-primary/30 hover:bg-card/70"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-sm text-muted-foreground">{desc}</p>
                </div>
              </div>
            ))}
            <div className="mt-4 flex flex-wrap gap-3">
              <Link to="/contact?type=demo">
                <Button size="lg" variant="outline" className="w-full rounded-full sm:w-auto">
                  בקשת הדגמה
                </Button>
              </Link>
              <Link to="/register">
                <Button size="lg" className="w-full rounded-full shadow-lg shadow-primary/30 sm:w-auto">
                  הרשמה
                </Button>
              </Link>
            </div>
          </div>

          <div className="relative">
            <ProductScreenshot
              className="mockup-glow animate-float"
              src={tab.screenshot.src}
              alt={tab.screenshot.alt}
              caption={tab.screenshot.caption}
            />
            <div className="pointer-events-none absolute -inset-8 -z-10 rounded-3xl bg-primary/8 blur-3xl" />
          </div>
        </div>
      </div>
    </section>
  );
}

export function FaqSection() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="border-t border-border/30 bg-card/10 px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-2xl">
        <h2 className="mb-2 text-center text-2xl font-bold sm:text-3xl">יש לכם שאלות?</h2>
        <p className="mb-10 text-center text-sm text-muted-foreground">תשובות לשאלות הנפוצות</p>
        <div className="space-y-3">
          {FAQ.map((item, i) => (
            <div
              key={item.q}
              className={cn(
                'overflow-hidden rounded-2xl border transition-all duration-300',
                open === i
                  ? 'border-primary/30 bg-card shadow-lg shadow-primary/5'
                  : 'border-border/50 bg-card/40 hover:border-border',
              )}
            >
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                className="flex w-full items-center justify-between px-5 py-4 text-start font-medium"
              >
                {item.q}
                <ChevronDown className={cn('h-5 w-5 shrink-0 text-primary transition-transform duration-300', open === i && 'rotate-180')} />
              </button>
              <div className={cn('grid transition-all duration-300', open === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                <div className="overflow-hidden">
                  <p className="border-t border-border/50 px-5 py-4 text-sm leading-relaxed text-muted-foreground">
                    {item.a}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CtaSection() {
  return (
    <section className="px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-4xl">
        <div className="cta-glow relative overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-br from-primary/12 via-card/80 to-accent/10 px-6 py-14 text-center backdrop-blur-sm sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute inset-0 animate-shimmer" />
          <div className="pointer-events-none absolute -top-20 start-1/2 h-40 w-80 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
          <h2 className="relative text-3xl font-bold sm:text-4xl">מוכנים להתחיל?</h2>
          <p className="relative mt-3 text-muted-foreground">
            גלו מודעות, בקשו הדגמה או הירשמו — בלי מספרי לקוחות או הבטחות תשואה
          </p>
          <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/market">
              <Button size="lg" className="px-10 shadow-lg shadow-primary/30">
                <Search className="h-4 w-4" />
                חפש נכסים עכשיו
              </Button>
            </Link>
            <Link to="/contact?type=demo">
              <Button size="lg" variant="outline" className="rounded-full border-primary/30 px-10 hover:bg-primary/10">
                בקשת הדגמה
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function FooterSupportLink() {
  const { user } = useAuth();
  const to = user ? resolvePublicSupportPath(user) : '/help#personal-support';
  return <Link to={to}>מרכז התמיכה</Link>;
}

export function LandingFooter() {
  return (
    <footer className="public-footer" dir="rtl">
      <div className="pf-grid">
        <div className="pf-brand">
          <Link to="/" className="inline-block">
            <span className="text-xl font-extrabold">
              <span className="text-foreground">Nex</span>
              <span className="text-primary">Estate</span>
            </span>
          </Link>
          <p>
            פלטפורמת נדל״ן המחברת בין מחפשי נכסים, בעלי נכסים ואנשי מקצוע — חיפוש, שיווק וניהול נדל״ן במקום אחד.
          </p>
        </div>

        {Object.entries(PUBLIC_FOOTER_SECTIONS).map(([title, links]) => (
          <div key={title}>
            <h4>{title}</h4>
            <ul>
              {links.map((link) => (
                <li key={link.label}>
                  <Link to={link.to}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div>
          <h4>יצירת קשר</h4>
          <ul>
            <li>
              <Link to="/contact" className="font-medium text-primary">
                יצירת קשר
              </Link>
            </li>
            <li>
              <Link to="/help#faq">שאלות נפוצות</Link>
            </li>
            <li>
              <Link to="/help">עזרה למבקרים</Link>
            </li>
            <li>
              <FooterSupportLink />
            </li>
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            אנחנו כאן כדי לעזור לכם להפיק יותר מ-NexEstate.
          </p>
        </div>
      </div>

      <div className="pf-bottom">
        <p>© 2026 NexEstate. כל הזכויות שמורות.</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link to="/terms">תנאי שימוש</Link>
          <Link to="/privacy">מדיניות פרטיות</Link>
          <Link to="/cookies">עוגיות</Link>
          <Link to="/listing-terms">תנאי פרסום</Link>
          <Link to="/accessibility">נגישות</Link>
        </div>
      </div>
    </footer>
  );
}
