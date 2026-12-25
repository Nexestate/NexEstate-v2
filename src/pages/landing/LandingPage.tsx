import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import {
  AuctionsSection,
  CategoriesSection,
  CtaSection,
  FAQ,
  FaqSection,
  FeaturesSection,
  HeroSection,
  RecentDealsSection,
} from '../../components/landing/LandingSections';
import { setPublicPageMeta } from '../../lib/publicPageMeta';
import { faqJsonLd, siteJsonLd } from '../../lib/publicStructuredData';

const LANDING_DESCRIPTION =
  'פלטפורמת נדל״ן לשוק הישראלי, המחברת בין מחפשי נכסים, בעלי נכסים ואנשי מקצוע — עם כלים לחיפוש, שיווק וניהול נדל״ן.';

export function LandingPage() {
  const { hash } = useLocation();

  useEffect(
    () =>
      setPublicPageMeta({
        title: 'NexEstate — כל עולם הנדל״ן. במקום אחד.',
        description: LANDING_DESCRIPTION,
        canonicalPath: '/',
        jsonLd: [...siteJsonLd(window.location.origin), faqJsonLd(FAQ)],
      }),
    [],
  );

  useEffect(() => {
    if (!hash) return;
    const id = hash.replace('#', '');
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash]);

  return (
    <PublicLayout>
      <HeroSection />
      <CategoriesSection />
      <RecentDealsSection />
      <AuctionsSection />
      <FeaturesSection />
      <FaqSection />
      <CtaSection />
    </PublicLayout>
  );
}
