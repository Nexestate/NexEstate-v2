import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import '../../components/landing/publicMarketing.css';
import { PublicLayout } from '../../components/layout/PublicLayout';
import {
  ACCESSIBILITY_DOCUMENT,
  COOKIES_DOCUMENT,
  LISTING_TERMS_DOCUMENT,
  PRIVACY_DOCUMENT,
  TERMS_DOCUMENT,
  type LegalDocument,
} from '../../data/legalDrafts';
import { setPublicPageMeta } from '../../lib/publicPageMeta';

function LegalDocumentView({ doc }: { doc: LegalDocument }) {
  useEffect(
    () =>
      setPublicPageMeta({
        title: `${doc.title} | NexEstate`,
        description: doc.metaDescription,
        canonicalPath: `/${doc.slug === 'listing-terms' ? 'listing-terms' : doc.slug}`,
        // Draft legal pages stay reachable but must not be indexed until owner legal approval.
        robots: 'noindex, follow',
      }),
    [doc],
  );

  return (
    <PublicLayout>
      <div className="public-legal" dir="rtl">
        <div className="legal-shell">
          <p className="text-sm text-muted-foreground">
            <Link to="/" className="hover:text-primary">
              דף הבית
            </Link>
            <span className="mx-2 opacity-50">/</span>
            <span className="text-foreground">{doc.title}</span>
          </p>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight">{doc.title}</h1>
          <div className="legal-draft-banner mt-4">{doc.statusNote}</div>

          <nav className="legal-toc" aria-label="תוכן עניינים">
            <p className="mb-2 text-xs font-bold text-foreground">תוכן העניינים</p>
            {doc.sections.map((s) => (
              <a key={s.id} href={`#${s.id}`}>
                {s.title}
              </a>
            ))}
          </nav>

          {doc.sections.map((s) => (
            <section key={s.id} id={s.id} className="legal-section">
              <h2>{s.title}</h2>
              {s.paragraphs.map((p) => (
                <p key={p.slice(0, 48)} className="mt-2">
                  {p}
                </p>
              ))}
              {s.bullets?.length ? (
                <ul>
                  {s.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}

          <section className="legal-section">
            <h2>יצירת קשר</h2>
            <p className="mt-2">
              לשאלות על מסמך זה השתמשו ב{' '}
              <Link to="/contact" className="text-primary hover:underline">
                טופס יצירת הקשר
              </Link>
              .
            </p>
          </section>

          <p className="mt-10 text-xs text-muted-foreground">
            מסמכים קשורים:{' '}
            <Link to="/terms" className="text-primary hover:underline">
              תנאי שימוש
            </Link>
            {' · '}
            <Link to="/privacy" className="text-primary hover:underline">
              פרטיות
            </Link>
            {' · '}
            <Link to="/cookies" className="text-primary hover:underline">
              עוגיות
            </Link>
            {' · '}
            <Link to="/listing-terms" className="text-primary hover:underline">
              תנאי פרסום
            </Link>
            {' · '}
            <Link to="/accessibility" className="text-primary hover:underline">
              נגישות
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

export function TermsPage() {
  return <LegalDocumentView doc={TERMS_DOCUMENT} />;
}

export function PrivacyPage() {
  return <LegalDocumentView doc={PRIVACY_DOCUMENT} />;
}

export function CookiesPage() {
  return <LegalDocumentView doc={COOKIES_DOCUMENT} />;
}

export function ListingTermsPage() {
  return <LegalDocumentView doc={LISTING_TERMS_DOCUMENT} />;
}

export function AccessibilityPage() {
  return <LegalDocumentView doc={ACCESSIBILITY_DOCUMENT} />;
}
