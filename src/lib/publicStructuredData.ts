/** schema.org JSON-LD builders for public pages. Only fields already shown publicly are used. */

type Json = Record<string, unknown>;

const SITE_NAME = 'NexEstate';

function clean<T extends Json>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && v.length === 0)),
  ) as T;
}

export function listingJsonLd(input: {
  url: string;
  title: string;
  description?: string | null;
  listingType: 'sale' | 'rent';
  price?: number | null;
  city?: string | null;
  region?: string | null;
  neighborhood?: string | null;
  areaSqm?: number | null;
  imageUrl?: string | null;
  publishedAt?: string | null;
}): Json {
  // Street address is deliberately omitted: it is only public when the broker opts in.
  const address = clean({
    '@type': 'PostalAddress',
    addressLocality: input.neighborhood ? `${input.neighborhood}, ${input.city ?? ''}`.replace(/, $/, '') : input.city,
    addressRegion: input.region,
    addressCountry: 'IL',
  });
  return clean({
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: input.title,
    description: input.description?.slice(0, 500),
    url: input.url,
    image: input.imageUrl,
    datePosted: input.publishedAt?.slice(0, 10),
    contentLocation: clean({ '@type': 'Place', address }),
    floorSize:
      input.areaSqm != null ? { '@type': 'QuantitativeValue', value: input.areaSqm, unitCode: 'MTK' } : undefined,
    offers:
      input.price != null && input.price > 0
        ? {
            '@type': 'Offer',
            price: input.price,
            priceCurrency: 'ILS',
            businessFunction:
              input.listingType === 'rent' ? 'http://purl.org/goodrelations/v1#LeaseOut' : 'http://purl.org/goodrelations/v1#Sell',
          }
        : undefined,
  });
}

export function agentJsonLd(input: {
  url: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  telephone?: string | null;
  email?: string | null;
  areaServed?: string[];
  sameAs?: string | null;
  isOrganization?: boolean;
}): Json {
  return clean({
    '@context': 'https://schema.org',
    '@type': 'RealEstateAgent',
    name: input.name,
    description: input.description?.slice(0, 500),
    url: input.url,
    image: input.imageUrl,
    telephone: input.telephone,
    email: input.email,
    areaServed: input.areaServed?.map((a) => ({ '@type': 'Place', name: a })),
    sameAs: input.sameAs,
    parentOrganization: input.isOrganization ? undefined : { '@type': 'Organization', name: SITE_NAME },
  });
}

export function faqJsonLd(items: readonly { q: string; a: string }[]): Json {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((i) => ({
      '@type': 'Question',
      name: i.q,
      acceptedAnswer: { '@type': 'Answer', text: i.a },
    })),
  };
}

export function siteJsonLd(origin: string): Json[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE_NAME,
      url: origin,
      logo: `${origin}/favicon.svg`,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      url: origin,
      inLanguage: 'he-IL',
    },
  ];
}
