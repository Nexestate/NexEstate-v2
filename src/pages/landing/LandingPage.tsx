import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { PublicLayout } from '../../components/layout/PublicLayout';
import {
  CategoriesSection,
  CtaSection,
  FAQ,
  FaqSection,
  FeaturesSection,
  HeroSection,
} from '../../components/landing/LandingSections';
import { setPublicPageMeta } from '../../lib/publicPageMeta';
import { faqJsonLd, siteJsonLd } from '../../lib/publicStructuredData';
import { BRAND_HERO_SUBTITLE_HE, BRAND_PAGE_TITLE } from '../../data/brandCopy';

export function LandingPage() {
  const { hash } = useLocation();

  useEffect(
    () =>
      setPublicPageMeta({
        title: BRAND_PAGE_TITLE,
        description: BRAND_HERO_SUBTITLE_HE,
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
      <FeaturesSection />
      <FaqSection />
      <CtaSection />
    </PublicLayout>
  );
}
