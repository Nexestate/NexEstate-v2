import type { MarketingSearchFilters as SearchFilters } from '../../lib/marketingListingSearch';
import { AMENITY_LABELS, CONDITION_LABELS, MARKETING_SUBTYPE_LABELS, type MarketingPropertySubtype, type PropertyCondition } from '../../lib/marketingListingAttributes';
import { Input } from '../ui/Input';
import { MoneyInput } from '../ui/MoneyInput';

type Props = {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
};

const SELECT =
  'flex h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm';

export function MarketingAdvancedFilters({ filters, onChange }: Props) {
  const set = (patch: Partial<SearchFilters>) => onChange({ ...filters, ...patch });

  return (
    <div className="grid gap-3 rounded-2xl border border-border bg-muted/10 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <FilterSelect
        label="סוג עסקה"
        value={filters.listingType ?? ''}
        onChange={(v: string) => set({ listingType: v ? (v as 'sale' | 'rent') : undefined })}
        options={[
          ['', 'הכל'],
          ['sale', 'מכירה'],
          ['rent', 'השכרה'],
        ]}
      />
      <FilterSelect
        label="סוג נכס"
        value={filters.subtype ?? ''}
        onChange={(v: string) => set({ subtype: v ? (v as MarketingPropertySubtype) : undefined })}
        options={[['', 'הכל'], ...Object.entries(MARKETING_SUBTYPE_LABELS).map(([k, l]) => [k, l] as [string, string])]}
      />
      <Input label="עיר" value={filters.city ?? ''} onChange={(e) => set({ city: e.target.value || undefined })} />
      <Input label="אזור" value={filters.region ?? ''} onChange={(e) => set({ region: e.target.value || undefined })} />
      <Input label="שכונה" value={filters.neighborhood ?? ''} onChange={(e) => set({ neighborhood: e.target.value || undefined })} />
      <FilterSelect
        label="מצב הנכס"
        value={filters.condition ?? ''}
        onChange={(v) => set({ condition: v ? v as PropertyCondition : undefined })}
        options={[['', 'הכל'], ...Object.entries(CONDITION_LABELS)]}
      />
      <MoneyInput
        label="מחיר מ-"
        value={filters.minPrice != null ? String(filters.minPrice) : ''}
        onChange={(v) => set({ minPrice: v ? Number(v) : undefined })}
      />
      <MoneyInput
        label="מחיר עד"
        value={filters.maxPrice != null ? String(filters.maxPrice) : ''}
        onChange={(v) => set({ maxPrice: v ? Number(v) : undefined })}
      />
      <Input
        label="חדרים מינימום"
        type="number"
        step="0.5"
        value={filters.minRooms ?? ''}
        onChange={(e) => set({ minRooms: e.target.value ? Number(e.target.value) : undefined })}
      />
      <Input
        label="שטח מינימום (מ״ר)"
        type="number"
        value={filters.minAreaSqm ?? ''}
        onChange={(e) => set({ minAreaSqm: e.target.value ? Number(e.target.value) : undefined })}
      />
      <details className="sm:col-span-2 lg:col-span-4">
        <summary className="cursor-pointer py-2 text-sm font-medium">מאפיינים ({filters.requiredAmenities?.length ?? 0})</summary>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {Object.entries(AMENITY_LABELS).map(([key, label]) => (
            <label key={key} className="flex min-h-10 items-center gap-2 text-sm">
              <input type="checkbox" checked={filters.requiredAmenities?.includes(key) ?? false}
                onChange={(event) => {
                  const current = filters.requiredAmenities ?? [];
                  set({ requiredAmenities: event.target.checked ? [...current, key] : current.filter((item) => item !== key) });
                }} />
              {label}
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <select aria-label={label} className={SELECT} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}
