import {
  AMENITY_LABELS,
  CONDITION_LABELS,
  MARKETING_SUBTYPE_LABELS,
  amenitiesForDisplay,
  coerceMarketingAttributes,
} from '../../lib/marketingListingAttributes';

type Props = {
  attributes: unknown;
  areaSqm: number | null;
  floor: number | null;
  region?: string | null;
  neighborhood?: string | null;
  listingType: 'sale' | 'rent';
};

export function MarketingListingPublicFacts({
  attributes,
  areaSqm,
  floor,
  region,
  neighborhood,
  listingType,
}: Props) {
  const attrs = coerceMarketingAttributes(attributes);
  const amenityKeys = attrs ? amenitiesForDisplay(attrs) : [];

  const facts: { label: string; value: string }[] = [];
  if (attrs?.subtype) facts.push({ label: 'סוג', value: MARKETING_SUBTYPE_LABELS[attrs.subtype] });
  if (region) facts.push({ label: 'אזור', value: region });
  if (neighborhood) facts.push({ label: 'שכונה', value: neighborhood });
  if (attrs?.builtAreaSqm ?? areaSqm)
    facts.push({ label: 'שטח', value: `${attrs?.builtAreaSqm ?? areaSqm} מ״ר` });
  if (attrs?.rooms) facts.push({ label: 'חדרים', value: String(attrs.rooms) });
  if (attrs?.bathrooms) facts.push({ label: 'חדרי רחצה', value: String(attrs.bathrooms) });
  if (attrs?.floor ?? floor != null) {
    const f = attrs?.floor ?? floor!;
    const total = attrs?.totalFloors;
    facts.push({ label: 'קומה', value: total ? `${f} / ${total}` : String(f) });
  }
  if (attrs?.condition) facts.push({ label: 'מצב', value: CONDITION_LABELS[attrs.condition] });
  if (attrs?.yearBuilt) facts.push({ label: 'שנת בנייה', value: String(attrs.yearBuilt) });
  if (listingType === 'rent' && attrs?.hoaMonthly)
    facts.push({ label: 'ועד בית', value: `₪${attrs.hoaMonthly}` });

  if (!facts.length && !amenityKeys.length) return null;

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-muted/10 p-4">
      {facts.length > 0 ? (
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="text-muted-foreground">{f.label}</dt>
              <dd className="font-medium">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {amenityKeys.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {amenityKeys.map((k) => (
            <span key={k} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
              {AMENITY_LABELS[k]}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}