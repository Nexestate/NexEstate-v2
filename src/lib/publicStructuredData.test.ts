import { describe, expect, it } from 'vitest';
import { agentJsonLd, listingJsonLd } from './publicStructuredData';

describe('public structured data', () => {
  it('listing: offer in ILS, no street address, empty fields dropped', () => {
    const ld = listingJsonLd({
      url: 'https://www.nexestate.co/market/listing/1',
      title: 'דירה',
      listingType: 'rent',
      price: 6200,
      city: 'חיפה',
      neighborhood: 'כרמל',
      description: '',
    });
    expect(ld['@type']).toBe('RealEstateListing');
    expect(ld.offers).toMatchObject({ price: 6200, priceCurrency: 'ILS' });
    expect(JSON.stringify(ld)).not.toContain('streetAddress');
    expect(ld).not.toHaveProperty('description');
    expect(ld.contentLocation).toMatchObject({ address: { addressLocality: 'כרמל, חיפה', addressCountry: 'IL' } });
  });

  it('listing without price has no offer', () => {
    expect(listingJsonLd({ url: 'u', title: 't', listingType: 'sale', price: null })).not.toHaveProperty('offers');
  });

  it('agent: only provided public contact fields', () => {
    const ld = agentJsonLd({ url: 'u', name: 'משרד', telephone: null, areaServed: [] });
    expect(ld).not.toHaveProperty('telephone');
    expect(ld).not.toHaveProperty('areaServed');
  });
});
